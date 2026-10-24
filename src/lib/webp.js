import webpmux from 'node-webpmux';

const { Image } = webpmux;

/**
 * Injeta o EXIF que o WhatsApp usa para exibir nome do pacote e autor.
 */
export async function addStickerMetadata(webpBuffer, { pack, author, emojis = ['🎨'], packId }) {
  const image = new Image();
  await image.load(webpBuffer);

  const json = {
    'sticker-pack-id': packId,
    'sticker-pack-name': pack,
    'sticker-pack-publisher': author,
    'sticker-pack-publisher-name': author,
    emojis,
  };

  const jsonBuffer = Buffer.from(JSON.stringify(json), 'utf8');
  const exif = Buffer.concat([
    Buffer.from([
      0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00,
      0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00,
      0x00, 0x00,
    ]),
    jsonBuffer,
  ]);
  exif.writeUIntLE(jsonBuffer.length, 14, 4);

  image.exif = exif;
  return image.save(null);
}
