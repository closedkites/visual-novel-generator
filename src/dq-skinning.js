// Dual quaternion skinning for every skinned mesh rendered by three.js.
// Linear blend skinning averages bone matrices, so bent elbows and knees lose
// volume and twisted wrists or shoulders collapse into a "candy wrapper".
// Blending rigid transforms as dual quaternions keeps limbs round. A vertex
// whose bones carry scale falls back to linear blending, and a material can
// opt out with `material.defines.LINEAR_SKINNING`.
import { ShaderChunk } from "three";

const pars = /* glsl */ `
#ifndef LINEAR_SKINNING
vec4 dqQuat( mat3 m ) {
	float tr = m[0][0] + m[1][1] + m[2][2];
	vec4 q;
	if ( tr > 0.0 ) {
		float s = sqrt( tr + 1.0 ) * 2.0;
		q = vec4( ( m[1][2] - m[2][1] ) / s, ( m[2][0] - m[0][2] ) / s, ( m[0][1] - m[1][0] ) / s, 0.25 * s );
	} else if ( m[0][0] > m[1][1] && m[0][0] > m[2][2] ) {
		float s = sqrt( 1.0 + m[0][0] - m[1][1] - m[2][2] ) * 2.0;
		q = vec4( 0.25 * s, ( m[1][0] + m[0][1] ) / s, ( m[2][0] + m[0][2] ) / s, ( m[1][2] - m[2][1] ) / s );
	} else if ( m[1][1] > m[2][2] ) {
		float s = sqrt( 1.0 + m[1][1] - m[0][0] - m[2][2] ) * 2.0;
		q = vec4( ( m[1][0] + m[0][1] ) / s, 0.25 * s, ( m[2][1] + m[1][2] ) / s, ( m[2][0] - m[0][2] ) / s );
	} else {
		float s = sqrt( 1.0 + m[2][2] - m[0][0] - m[1][1] ) * 2.0;
		q = vec4( ( m[2][0] + m[0][2] ) / s, ( m[2][1] + m[1][2] ) / s, 0.25 * s, ( m[0][1] - m[1][0] ) / s );
	}
	return q;
}
vec4 dqMul( vec4 a, vec4 b ) {
	return vec4( a.w * b.xyz + b.w * a.xyz + cross( a.xyz, b.xyz ), a.w * b.w - dot( a.xyz, b.xyz ) );
}
float dqRigidError( mat4 m ) {
	vec3 x = m[0].xyz, y = m[1].xyz, z = m[2].xyz;
	vec3 scaleError = abs( vec3( dot( x, x ), dot( y, y ), dot( z, z ) ) - 1.0 );
	vec3 shearError = abs( vec3( dot( x, y ), dot( x, z ), dot( y, z ) ) );
	vec3 error = max( scaleError, shearError );
	float handednessError = abs( dot( cross( x, y ), z ) - 1.0 );
	return max( max( max( error.x, error.y ), error.z ), handednessError );
}
void dqAdd( mat4 m, float w, vec4 pivot, inout vec4 real, inout vec4 dual ) {
	if ( w <= 0.0 ) return;
	vec4 q = normalize( dqQuat( mat3( m ) ) );
	if ( dot( q, pivot ) < 0.0 ) q = - q;
	vec4 d = 0.5 * dqMul( vec4( m[3].xyz, 0.0 ), q );
	real += w * q;
	dual += w * d;
}
vec3 dqRotate( vec4 q, vec3 v ) {
	return v + 2.0 * cross( q.xyz, cross( q.xyz, v ) + q.w * v );
}
#endif
`;

const base = /* glsl */ `
#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
	#ifndef LINEAR_SKINNING
		float dqScale = max(
			max( skinWeight.x > 0.0 ? dqRigidError( boneMatX ) : 0.0, skinWeight.y > 0.0 ? dqRigidError( boneMatY ) : 0.0 ),
			max( skinWeight.z > 0.0 ? dqRigidError( boneMatZ ) : 0.0, skinWeight.w > 0.0 ? dqRigidError( boneMatW ) : 0.0 ) );
		bool dqUse = dqScale < 0.005;
		vec4 dqReal = vec4( 0.0 );
		vec4 dqDual = vec4( 0.0 );
		if ( dqUse ) {
			float strongest = max( max( skinWeight.x, skinWeight.y ), max( skinWeight.z, skinWeight.w ) );
			mat4 pivotBone = boneMatX;
			if ( skinWeight.x < strongest ) {
				if ( skinWeight.y == strongest ) pivotBone = boneMatY;
				else if ( skinWeight.z == strongest ) pivotBone = boneMatZ;
				else pivotBone = boneMatW;
			}
			vec4 pivot = normalize( dqQuat( mat3( pivotBone ) ) );
			dqAdd( boneMatX, skinWeight.x, pivot, dqReal, dqDual );
			dqAdd( boneMatY, skinWeight.y, pivot, dqReal, dqDual );
			dqAdd( boneMatZ, skinWeight.z, pivot, dqReal, dqDual );
			dqAdd( boneMatW, skinWeight.w, pivot, dqReal, dqDual );
			float len = length( dqReal );
			dqUse = len > 1e-5;
			if ( dqUse ) {
				dqReal /= len;
				dqDual /= len;
				dqDual -= dqReal * dot( dqReal, dqDual );
			}
		}
		vec3 dqMove = 2.0 * ( dqReal.w * dqDual.xyz - dqDual.w * dqReal.xyz + cross( dqReal.xyz, dqDual.xyz ) );
	#endif
#endif
`;

const normal = /* glsl */ `
#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	#ifndef LINEAR_SKINNING
	if ( dqUse ) {
		objectNormal = mat3( bindMatrixInverse ) * dqRotate( dqReal, mat3( bindMatrix ) * objectNormal );
		#ifdef USE_TANGENT
			objectTangent = mat3( bindMatrixInverse ) * dqRotate( dqReal, mat3( bindMatrix ) * objectTangent );
		#endif
	} else
	#endif
	{
		objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
		#ifdef USE_TANGENT
			objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
		#endif
	}
#endif
`;

const vertex = /* glsl */ `
#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	#ifndef LINEAR_SKINNING
	if ( dqUse ) {
		transformed = ( bindMatrixInverse * vec4( dqRotate( dqReal, skinVertex.xyz ) + dqMove, 1.0 ) ).xyz;
	} else
	#endif
	{
		vec4 skinned = vec4( 0.0 );
		skinned += boneMatX * skinVertex * skinWeight.x;
		skinned += boneMatY * skinVertex * skinWeight.y;
		skinned += boneMatZ * skinVertex * skinWeight.z;
		skinned += boneMatW * skinVertex * skinWeight.w;
		transformed = ( bindMatrixInverse * skinned ).xyz;
	}
#endif
`;

let installed = false;
export function installDualQuaternionSkinning() {
  if (installed || !ShaderChunk.skinning_pars_vertex?.includes("getBoneMatrix")) return;
  installed = true;
  ShaderChunk.skinning_pars_vertex = ShaderChunk.skinning_pars_vertex.replace(/#endif\s*$/, pars + "\n#endif\n");
  ShaderChunk.skinbase_vertex = base;
  ShaderChunk.skinnormal_vertex = normal;
  ShaderChunk.skinning_vertex = vertex;
}

// Switch a model between dual quaternion and linear skinning.
export function setLinearSkinning(root, linear) {
  root.traverse((n) => {
    if (!n.isSkinnedMesh) return;
    for (const m of Array.isArray(n.material) ? n.material : [n.material]) {
      if (!m) continue;
      const has = !!m.defines && "LINEAR_SKINNING" in m.defines;
      if (has === !!linear) continue;
      m.defines = { ...(m.defines || {}) };
      if (linear) m.defines.LINEAR_SKINNING = "";
      else delete m.defines.LINEAR_SKINNING;
      m.needsUpdate = true;
    }
  });
}
