#!/usr/bin/env python3
"""Monta app/xadrez.html: um único arquivo com tudo dentro (página, estilos, scripts e o motor em
WebAssembly em base64), para abrir com duplo clique, sem instalar nada.
Uso: engine/wasm/build.sh && python3 app/build.py"""
import base64, json, pathlib

root = pathlib.Path(__file__).resolve().parent
src = root / "src"
wasm = (root.parent / "build-wasm" / "engine.wasm").read_bytes()

def read(name):
    return (src / name).read_text(encoding="utf-8")

util, core = read("util.js"), read("core.js")
# O que o Web Worker recebe: utilitários + núcleo (o worker não enxerga o resto da página).
worker_source = json.dumps(util + "\n" + core).replace("</", "<\\/")
scripts = "\n".join([
    f"const WORKER_SOURCE = {worker_source};",
    util, read("labels.js"), read("levels.js"), read("book-lines.js"), read("book-real.js"), read("pgn.js"), read("import.js"), core, read("engine-client.js"), read("stockfish-client.js"), read("main.js"),
])
assert "</script" not in scripts.lower().replace("<\\/", ""), "texto </script> dentro do código"

html = read("index.html")
html = (html.replace("{{CSS}}", read("style.css")).replace("{{SYMBOLS}}", read("pieces.svg"))
            .replace("{{WASM}}", base64.b64encode(wasm).decode()).replace("{{JS}}", scripts))
out = root / "xadrez.html"
out.write_text(html, encoding="utf-8")
(root.parent / "docs").mkdir(exist_ok=True)
(root.parent / "docs" / "jogar.html").write_text(html, encoding="utf-8")  # a página do GitHub Pages joga a mesma cópia
print(f"{out.relative_to(root.parent)}: {len(html) / 1024:.0f} KB (motor {len(wasm) / 1024:.0f} KB)")
