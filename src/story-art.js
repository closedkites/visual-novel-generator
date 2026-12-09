import mai from "./vn-art/mai.webp";
import minh from "./vn-art/minh.webp";
import studio from "./vn-art/studio.webp";
const baseArt = { mai, minh, studio };
export const artSrc = (a) => a?.image || a?.preview || baseArt[a?.base] || "";
