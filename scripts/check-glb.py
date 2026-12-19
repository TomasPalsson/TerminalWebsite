"""Checks a downloaded .glb is only 3D data: valid container, real images, no outside links, no stray bytes."""
import json, struct, sys

IMAGE_MAGIC = {b'\x89PNG': 'image/png', b'\xff\xd8\xff': 'image/jpeg', b'RIFF': 'image/webp', b'\xabKTX': 'image/ktx2'}

def check(path):
    data = open(path, 'rb').read()
    problems = []
    magic, version, length = struct.unpack_from('<4sII', data, 0)
    if magic != b'glTF' or version != 2: return ['not a glTF 2 binary']
    if length != len(data): problems.append(f'length header {length} != file size {len(data)} (hidden extra bytes?)')
    off, gltf, binchunk = 12, None, b''
    while off < length:
        clen, ctype = struct.unpack_from('<I4s', data, off)
        body = data[off + 8: off + 8 + clen]
        if ctype == b'JSON': gltf = json.loads(body)
        elif ctype == b'BIN\x00': binchunk = body
        else: problems.append(f'unknown chunk {ctype!r}')
        off += 8 + clen
    if gltf is None: return problems + ['no JSON chunk']
    for key in ('buffers', 'images'):
        for i, item in enumerate(gltf.get(key, [])):
            if 'uri' in item and not item['uri'].startswith('data:'):
                problems.append(f'{key}[{i}] points outside the file: {item["uri"][:80]}')
    views = gltf.get('bufferViews', [])
    for i, img in enumerate(gltf.get('images', [])):
        if 'bufferView' not in img: continue
        v = views[img['bufferView']]
        start = v.get('byteOffset', 0)
        head = binchunk[start:start + 4]
        kind = next((m for k, m in IMAGE_MAGIC.items() if head.startswith(k)), None)
        if kind is None: problems.append(f'image {i} is not a picture (starts {head!r})')
        elif img.get('mimeType') and img['mimeType'] != kind: problems.append(f'image {i} says {img["mimeType"]} but is {kind}')
    used = gltf.get('extensionsUsed', [])
    tris = sum(gltf['accessors'][p['indices']]['count'] // 3 for m in gltf.get('meshes', []) for p in m['primitives'] if 'indices' in p)
    print(f'{path.split("/")[-1]}: {len(data)/1e6:.1f} MB, {len(gltf.get("meshes", []))} meshes, ~{tris} triangles, '
          f'{len(gltf.get("images", []))} images, {len(gltf.get("animations", []))} animations, {len(gltf.get("skins", []))} skins, '
          f'extensions {used or "none"}, generator {gltf.get("asset", {}).get("generator")}')
    return problems

if __name__ == '__main__':
    bad = False
    for p in sys.argv[1:]:
        found = check(p)
        print('  SAFE: only 3D data' if not found else '  PROBLEMS: ' + '; '.join(found))
        bad |= bool(found)
    sys.exit(1 if bad else 0)
