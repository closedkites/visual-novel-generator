import { instance } from "./model.js";
import { duplicate, widget } from "./composition.js";
import { storyNode } from "./story-model.js";
import piano from "./summer-assets/piano.glb";
import haruka from "./summer-assets/haruka-singing.glb";
import melody from "./summer-assets/humming.json";

export function addSummerMusic(p) {
  const living = p.scenes.find(
    (scene) =>
      scene.id === p.summer.rooms.find((room) => room.id === "living")?.sceneId,
  );
  if (!living) return;
  const instruments = [
    {
      id: "summer-piano",
      name: "Đàn phím gỗ và bản nhạc",
      data: piano,
      kind: "glb",
      clips: [],
    },
    {
      id: "summer-singer",
      name: "Haruka · ngân nga",
      data: haruka,
      kind: "glb",
      clips: ["Sinh hoạt"],
      durations: [4],
    },
  ];
  for (const asset of instruments)
    if (!p.assets.some((item) => item.id === asset.id)) p.assets.push(asset);
  if (!p.media.some((m) => m.id === melody.id)) p.media.push({ ...melody });
  const titles = ["Giai điệu bên cửa sổ", "Bốn nốt nhạc cùng Haruka"];
  const ids = [
    "summer-observation-haruka-song",
    "summer-dialogue-haruka-music",
  ];
  for (const [i, id] of ids.entries()) {
    if (p.scenes.some((scene) => scene.id === id)) continue;
    const sc = duplicate(living, titles[i]);
    Object.assign(sc, {
      id,
      auto: true,
      rate: 0,
      gain: 25,
      heat: 0,
      heatRate: 0,
      fixedCamera: true,
      sounds: [],
      dialogue: [],
      ui: [],
    });
    sc.objects = sc.objects.filter(
      (o) =>
        !["chair", "tablelow", "books"].includes(
          p.assets.find((a) => a.id === o.asset)?.interiorModel?.split("/")[1],
        ),
    );
    sc.objects.push(
      instance(instruments[0], [-0.7, 0.04, 0.98], -6),
      instance(instruments[1], [0.16, 0.045, 0.26], -30),
    );
    sc.camera =
      i === 0
        ? { eye: [-1.95, 1.6, 2.66], target: [-0.12, 1.14, 0.49], fov: 48 }
        : { eye: [-1.18, 1.66, 2.58], target: [-0.46, 0.99, 0.69], fov: 55 };
    if (i === 0) {
      sc.sounds.push({
        id: id + "-hum",
        media: melody.id,
        at: 0,
        start: 0,
        end: melody.duration,
        volume: 0.65,
        loop: true,
      });
    } else {
      const options = ["Đô", "Rê", "Mi", "Sol"],
        tones = [261.63, 293.66, 329.63, 392];
      const prompts = [
        "Haruka đếm nhịp. Mở đầu bằng nốt Mi.",
        "Lên nốt Sol ở phách tiếp theo.",
        "Trở về nốt Mi.",
        "Giữ nốt Đô để khép câu nhạc.",
      ];
      sc.taskSteps = [2, 3, 2, 0].map((answer, k) => ({
        prompt: prompts[k],
        options: [...options],
        tones: [...tones],
        answer,
      }));
      const bar = widget("cells", 6, 7);
      Object.assign(bar, {
        label: "Câu nhạc",
        symbol: "♫",
        color: "#d6a154",
        w: 27,
      });
      sc.ui.push(bar);
    }
    p.scenes.push(sc);
    p.story.nodes.push({
      ...storyNode("scene", sc.name, id),
      id: "visit-" + id,
      background: "",
    });
  }
}
