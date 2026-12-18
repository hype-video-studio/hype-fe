"""Repack the pinned Qwen ONNX graph to avoid duplicating 1.4 GB inside the browser's WASM heap."""
from pathlib import Path
import mmap

def number(n):
    out = bytearray()
    while n > 127:
        out.append((n & 127) | 128)
        n >>= 7
    out.append(n)
    return bytes(out)

def fields(view):
    def integer(i):
        n = 0
        for bits in range(0, 64, 7):
            b = view[i]
            i += 1
            n |= (b & 127) << bits
            if b < 128:
                return n, i
        raise ValueError("invalid protobuf integer")
    i = 0
    while i < len(view):
        start = i
        key, i = integer(i)
        wire = key & 7
        data = i
        if wire == 0:
            _, i = integer(i)
        elif wire == 2:
            size, data = integer(i)
            i = data + size
        elif wire in (1, 5):
            i += 8 if wire == 1 else 4
        else:
            raise ValueError('unexpected wire type')
        if i > len(view):
            raise ValueError('truncated protobuf')
        yield key, view[data:i], view[start:i]

def block(field, data):
    return number((field << 3) + 2) + number(len(data)) + data

def separate(source, output):
    # Only called after checksum verification on the exact pinned graph.
    target = output.with_name(output.name + '_data')
    def tensor(t, dest):
        out = bytearray()
        for key, value, full in fields(t):
            if key == (14 << 3):
                if value[0] != 0: raise ValueError("expected embedded data")
                continue
            if key != (9 << 3 | 2) or len(value) < 65536:
                out.extend(full)
                continue
            dest.write(bytes((-dest.tell()) % 64))
            for k, v in [('location',target.name), ('offset',str(dest.tell())), ('length',str(len(value)))]:
                out.extend(block(13, block(1,k.encode())+block(2,v.encode())))
            out.extend(number(14 << 3) + number(1))
            dest.write(value)
        return bytes(out)
    def pack(view, dest):
        model = bytearray()
        for key, data, raw in fields(view):
            if key != (7 << 3 | 2):
                model.extend(raw)
                continue
            graph = bytearray()
            for graphkey, value, full in fields(data):
                if graphkey == (5 << 3 | 2):
                    graph.extend(block(5,tensor(value,dest)))
                else:
                    graph.extend(full)
            model.extend(block(7,bytes(graph)))
        return model
    with source.open('rb') as f, mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ) as buf, target.open('wb') as dest:
        graph = pack(memoryview(buf),dest)
        if len(graph)>100_000_000 or dest.tell()==0:
            raise ValueError("unexpected graph layout")
        output.write_bytes(graph)
