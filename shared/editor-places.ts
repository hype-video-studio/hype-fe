import type { Script } from './studio';

export type PlaceOption = {
  name: string;
  area: string;
  photoId: number | null;
};

function limit(value: string, length: number) {
  return value.slice(0, length).replace(/[\uD800-\uDBFF]$/, '');
}

// The editor saves a script, never a new plan. Keep timing and the user's writing
// unless it literally refers to the old name. The server resolves artwork on save.
export function withEditorPlaces(script: Script, route: string[]): Script {
  return {
    ...script,
    cuts: script.cuts.map((cut, i) => {
      const place = route[i]?.trim();
      if (!place || place === cut.place) return cut;
      const rename = (value: string, length: number) =>
        limit(
          value.replaceAll(cut.place, () => place),
          length
        );
      return {
        ...cut,
        place,
        title:
          cut.title === limit(cut.place, 60)
            ? limit(place, 60)
            : rename(cut.title, 60),
        scene: rename(cut.scene, 350),
        motion: rename(cut.motion, 550),
        continuePrevious: cut.continuePrevious && place === route[i - 1],
        photo: cut.photo?.origin === 'UPLOAD' ? cut.photo : null
      };
    })
  };
}
