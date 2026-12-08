/**
 * Minimal spec-compliant uncompressed PKZIP generator used to assemble
 * downloadable sample .apk archives for pre-configured ZenthioniX releases
 * before an admin uploads a compiled Android Studio APK binary.
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(buf: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntryInput {
  name: string;
  content: string | Uint8Array;
}

export function createStoreZip(entries: ZipEntryInput[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const dataBuf =
      typeof entry.content === 'string'
        ? Buffer.from(entry.content, 'utf8')
        : Buffer.from(entry.content);
    const checksum = crc32(dataBuf);

    // Local file header (30 bytes)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(0, 8); // compression method: store
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0x5d87, 12); // mod date (2026-12-07)
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localParts.push(localHeader, nameBuf, dataBuf);

    // Central directory header (46 bytes)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // signature
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(0, 10); // store
    centralHeader.writeUInt16LE(0, 12); // mod time
    centralHeader.writeUInt16LE(0x5d87, 14); // mod date
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra len
    centralHeader.writeUInt16LE(0, 32); // comment len
    centralHeader.writeUInt16LE(0, 34); // disk number start
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42); // relative offset

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // signature
  eocd.writeUInt16LE(0, 4); // disk number
  eocd.writeUInt16LE(0, 6); // cd start disk
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20); // comment len

  return Buffer.concat([...localParts, centralDir, eocd]);
}

export function buildSampleApkBuffer(meta: {
  name: string;
  packageId: string;
  version: string;
  category: string;
  releaseDate: string;
  minAndroid: string;
  description: string;
  releaseNotes: string;
}): Buffer {
  const manifestMf = [
    'Manifest-Version: 1.0',
    'Created-By: ZenthioniX Release Pipeline',
    `X-App-Name: ${meta.name}`,
    `X-Package-Id: ${meta.packageId}`,
    `X-App-Version: ${meta.version}`,
    `X-Release-Date: ${meta.releaseDate}`,
    '',
  ].join('\r\n');

  const androidManifest = [
    '<?xml version="1.0" encoding="utf-8"?>',
    `<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="${meta.packageId}" android:versionName="${meta.version}">`,
    `  <!-- Official ZenthioniX sample APK package stub. Upload a compiled signed APK in /admin to replace this archive. -->`,
    `  <application android:label="${meta.name}" />`,
    '</manifest>',
    '',
  ].join('\n');

  const readmeTxt = [
    `ZenthioniX Official App Package — ${meta.name} (${meta.version})`,
    '==============================================================',
    `Package ID:      ${meta.packageId}`,
    `Category:        ${meta.category}`,
    `Release Date:    ${meta.releaseDate}`,
    `Minimum Android: ${meta.minAndroid}`,
    '',
    'Description:',
    meta.description,
    '',
    'Release Notes:',
    meta.releaseNotes || 'Initial release.',
    '',
    'Note: This is a pre-configured sample APK placeholder archive generated by',
    'ZenthioniX Store so direct downloads work immediately out of the box.',
    'Sign in at /admin to upload and attach your compiled Android Studio .apk binary.',
    '',
  ].join('\n');

  return createStoreZip([
    { name: 'META-INF/MANIFEST.MF', content: manifestMf },
    { name: 'AndroidManifest.xml', content: androidManifest },
    { name: 'assets/zenthionix-release.txt', content: readmeTxt },
  ]);
}
