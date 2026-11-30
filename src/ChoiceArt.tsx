import art from "./content/art.json";
import config from "./content/thumbnails.json";
export type ArtKind = string;
export const thumbnails = config as Record<
  string,
  {
    artId: string;
    crop: { x: number; y: number; width: number; height: number };
    file?: string;
  }
>;
export function artFor(kind: string) {
  return art.find((a) => a.id === (thumbnails[kind]?.artId ?? kind)) ?? art[0];
}
export default function ChoiceArt({ kind }: { kind: ArtKind }) {
  const a = artFor(kind),
    thumbnail = thumbnails[kind];
  return (
    <img
      className="choice-art"
      src={`${import.meta.env.BASE_URL}${thumbnail?.file ?? a.file}`}
      width={960}
      height={600}
      alt=""
      loading="lazy"
      decoding="async"
    />
  );
}
