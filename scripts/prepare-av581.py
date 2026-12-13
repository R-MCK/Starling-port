"""Convert the Watt Institution AV581 8K Sketchfab GLB to the flight renderer.
Run from the project root with Python 3, numpy, node, ffmpeg and cwebp. See public/av581.txt.
"""
import json
from pathlib import Path
import struct
import subprocess
import sys

import numpy as np

with open(sys.argv[1], 'rb') as f:
    f.seek(12)
    length = struct.unpack('<I', f.read(4))[0]
    f.read(4)
    doc = json.loads(f.read(length))
    f.read(8)
    data = f.read()


def attribute(i):
    a = doc['accessors'][i]
    view = doc['bufferViews'][a['bufferView']]
    offset = view.get('byteOffset', 0) + a.get('byteOffset', 0)
    cols = {'VEC3': 3, 'VEC2': 2, 'SCALAR': 1}[a['type']]
    dtype = {5126: '<f4', 5125: '<u4'}[a['componentType']]
    return np.frombuffer(data, dtype, a['count']*cols, offset).reshape(-1, cols)


positions, uvs, triangles = [], [], []
for mesh in doc['meshes']:
    prim = mesh['primitives'][0]
    attrs = prim['attributes']
    triangles.append(attribute(prim['indices']).reshape(-1, 3) + sum(map(len, positions)))
    positions.append(attribute(attrs['POSITION']))
    uvs.append(attribute(attrs['TEXCOORD_0']))
faces = np.concatenate(triangles)
uv = np.concatenate(uvs)


def axes(forward, up):
    x = np.array(forward) / np.linalg.norm(forward)
    z = np.cross(up, x)
    z /= np.linalg.norm(z)
    return np.array([x, np.cross(z, x), z]).T


# Work in the raw scan frame, ignoring the display stand's world transform.
body = (np.concatenate(positions) - [.263, -.095, .037]) @ axes([.76, .15, .64], [.64, 0, -.76])
x, y, z = body.T
source_faces = faces
# Cut above the perch and gather the rump under the animated tail.
faces = faces[(x[faces] > -.199).all(axis=1)]
taper = np.clip((x + .19)/.215, 0, 1)
taper = np.sin(taper*np.pi/2)**.72
# Extend the rump into the shafts of the tail and smooth the tucked belly.
rear = np.minimum(x, 0)
belly = y + .021 - .026*np.exp(-((x+.062)/.083)**2)*np.clip((y+.03)/.1,0,1)
torso = np.stack([x*1.06+.026+rear*.63, belly*.86*taper, (z+.006)*.84*taper], axis=1)
# Rotate the raised bill onto the flight axis, blending through the neck.
head = (body - [.20,-.089,.018]) @ axes([.155,.075,.043], [0,-1,0])
head[:,0] += .35*np.maximum(0, head[:,0]-.073)
head = head*.98 + [.264,-.054,0]
t = np.clip((x-.035)/.146, 0, 1)[:,None]
flight = torso + (head-torso)*t*t*(3-2*t)

# Simplify in 3D, splitting UV islands at their seams while sharing positions.
ids = np.unique(faces)
grid = np.round(flight[ids]/.005).astype(int)
_, group = np.unique(grid, axis=0, return_inverse=True)
group = group.ravel()
counts = np.bincount(group)
def mean(values):
    return np.stack([np.bincount(group, c)/counts for c in values[ids].T], axis=1)
centers = mean(flight)
uvs = mean(uv)
seam = np.linalg.norm(uv[ids]-uvs[group],axis=1)>.009
split = np.bincount(group, weights=seam)[group]>0
index = np.zeros(len(x), dtype=int)
index[ids] = group
mapped = index[faces]
faces = faces[(mapped[:,0]!=mapped[:,1]) & (mapped[:,0]!=mapped[:,2]) & (mapped[:,1]!=mapped[:,2])]
index[ids[split]] = np.arange(split.sum())+len(counts)
vertices = np.vstack([np.c_[centers,uvs],np.c_[centers[group[split]],uv[ids[split]]]])
used, indices = np.unique(index[faces],return_inverse=True)
vertices = vertices[used]
assert len(used)<65536 and np.isfinite(vertices).all()
vertices[:,:3] += .5
assert vertices.min()>=0 and vertices.max()<=1
with open('public/av581.bin','wb') as out:
    out.write(struct.pack('<I',len(used)))
    out.write(np.round(vertices*65535).astype('<u2').tobytes())
    out.write(indices.astype('<u2').tobytes())
print(len(used),'vertices',len(faces),'triangles')
view = doc['bufferViews'][doc['images'][0]['bufferView']]
start = view['byteOffset']
subprocess.run(['cwebp','-quiet','-resize','3072','3072','-q','86','-o','public/av581.webp','--','-'],
               input=data[start:start+view['byteLength']],check=True)

# Keep the untrimmed tail and folded wing surfaces for the feather atlas.
geometry = np.c_[body, uv][source_faces].astype('<f4').tobytes()
subprocess.run(['node', 'scripts/bake-feathers.mjs'],
               input=struct.pack('<I', len(geometry))+geometry+data[start:start+view['byteLength']],
               check=True)
