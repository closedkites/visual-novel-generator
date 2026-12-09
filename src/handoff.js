import { zipSync, strToU8 } from "three/addons/libs/fflate.module.js";
import { artSrc } from "./story-art.js";
import { parseDataUrl } from "./data-url.js";
import { scriptFile } from "./story-model.js";
import { jsonParts } from "./big-json.js";

// project.json as bytes, built piece by piece: with large GLB models the
// text is longer than a browser string can be. Big files are stored without
// compression, which would take minutes and save little on base64 models.
function projectJson(project) {
  const pieces = jsonParts(project).map((p) => strToU8(p));
  const out = new Uint8Array(pieces.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of pieces) {
    out.set(p, at);
    at += p.length;
  }
  return out.length > 50e6 ? [out, { level: 0 }] : out;
}
const guide = `# Làm việc với project Visual Novel Studio

Người viết kịch bản chỉnh story.json. Người dựng game chỉnh game scene thủ công trong Visual Novel Studio; project.json là bản đầy đủ để mở hoặc khôi phục trong studio.

Khi người dùng yêu cầu viết truyện, hãy đọc story.json và sửa kịch bản trong đó. Giữ projectId và các mã scene thật trong scenes. Dùng mã cố định để tham chiếu nhân vật, phông nền và màn truyện. Tên hiển thị và lời thoại có thể đổi. Tranh thay bởi họa sĩ được lưu trong project và nối bằng mã mục ở thư viện.

story.entry là mã màn đầu. Các loại màn gồm line (hội thoại, đi tới next), choice (các nút choices với label và to), explore (các vùng spots có id, label, x, y, w, h và to), scene (chơi từ sceneId đến endSceneId theo thứ tự dự án, sau đó đi tới next), và end (kết truyện). Đích rỗng kết thúc game. Mỗi màn truyện có phòng 3D room (ví dụ office-linen), góc máy shot (wide, medium, door) và tùy chọn setId để dùng một game scene làm bối cảnh. Trong cast.left và cast.right, x, y, z tính theo mét, yaw theo độ và scale là tỉ lệ. Giữ nguyên dàn cảnh của người dựng khi chỉ sửa lời thoại. Tâm vùng bấm spots[].anchor là tọa độ [x,y,z] trong phòng, w và h là phần trăm kích thước khung nhìn. Các trường x, y cũ là vị trí dự phòng theo phần trăm. left, right và speaker dùng mã nhân vật; background dùng mã tranh trang trí trong phòng, chuỗi rỗng để bỏ trống.

gameShell lưu cài đặt phát hành, chính sách và xác nhận vào game. localization lưu ngôn ngữ gốc và các bản dịch theo mã trường. Viết lời cho cả hai ngôn ngữ khi tác giả yêu cầu bản song ngữ. Bố trí nhân vật được sửa khi chơi nằm trong summer.rooms[].cast theo mã nhân vật. Các danh sách weekdays và shifts đặt lịch cho nhiều thứ hoặc nhiều buổi.

Chạy thử các đích và bảo đảm mỗi lựa chọn trỏ tới màn có thật. Nếu cần một game scene mới, người dựng thêm scene trong studio rồi xuất lại kịch bản để lấy mã. Sau khi Codex sửa xong, chọn Kịch bản cho Codex → Nạp kịch bản đã chỉnh. Lúc nạp, studio giữ các scene và tranh người dùng đã thay.

Để mở từ đầu, giải nén bộ project, mở Visual Novel Studio, chọn Nhập JSON và chọn project.json. Để tiếp tục viết với Codex, mở thư mục đã giải nén làm project trong Codex.
`;
export function codexArchive(project) {
  const art = {};
  for (const k of ["characters", "backgrounds"])
    for (const a of project.story[k]) {
      const data = artSrc(a),
        match = /^data:image\/(jpeg|webp|png);base64,(.+)$/.exec(data);
      if (!match) continue;
      const bytes = parseDataUrl(data).bytes;
      art["art/" + k + "/" + encodeURIComponent(a.id) + "." + match[1]] = bytes;
    }
  return zipSync(
    {
      ...art,
      "project.json": projectJson(project),
      "story.json": strToU8(JSON.stringify(scriptFile(project), null, 2)),
      "AGENTS.md": strToU8(
        guide +
          (project.summer
            ? "\nProject này dùng mô phỏng sinh hoạt. Trong story.json, summer chứa lịch bảy ngày, phòng, nhân vật, hoạt động, thiện cảm và điều kiện kết thúc. encounters chứa các cuộc gặp theo ngày, buổi, phòng và người có mặt hoặc vắng nhà. dialogues gắn hội thoại với personId, roomId và lịch. entry=false dành cho đoạn nối. observations dùng probability từ 0 đến 1, previewSceneId cho cảnh quan sát. Với choices, requires.affection đặt ngưỡng trước khi chọn, rewards và text là kết quả, sceneId gọi minigame và nextDialogueId nối hội thoại sau khi hoàn thành. rooms[].doorSchedule là lịch 7 × 4, true là cửa khóa. away trong lịch nghĩa là ra khỏi nhà. schedules[0] là thứ Hai, mỗi người có bốn phòng theo thứ tự sáng, chiều, tối, đêm. Các mốc và hai kết thúc tham chiếu trực tiếp sceneId của project. Các màn visit-* là bố cục 3D cho bản đồ nhà. Có thể sửa hành động và điều kiện trong summer và nạp lại qua Kịch bản cho Codex. Trong studio, mở Lịch sinh hoạt để sửa trực tiếp và Game scene để chỉnh nội thất, camera và các bước tương tác.\n"
            : ""),
      ),
    },
    { level: 3 },
  );
}
