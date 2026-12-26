#!/usr/bin/env python3
"""Monta app/xadrez.html: um único arquivo com tudo dentro (página, estilos, scripts e o motor em
WebAssembly em base64), para abrir com duplo clique, sem instalar nada.
Uso: engine/wasm/build.sh && python3 app/build.py"""
import base64, json, pathlib, shutil

root = pathlib.Path(__file__).resolve().parent
src = root / "src"
wasm = (root.parent / "build-wasm" / "engine.wasm").read_bytes()

def read(name):
    return (src / name).read_text(encoding="utf-8")


def font(family, file, weight):
    data = base64.b64encode((src / "fonts" / file).read_bytes()).decode()
    return (f'@font-face{{font-family:"{family}";font-weight:{weight};font-display:swap;'
            f'src:url(data:font/woff2;base64,{data}) format("woff2")}}')


# Fontes (OFL, recortadas para o português; licenças em app/src/fonts) e cores, iguais em todas as páginas.
base_css = "\n".join([
    font("Bahiana", "Bahiana-Regular.woff2", 400),
    font("Alegreya Sans", "AlegreyaSans-Regular.woff2", 400),
    font("Alegreya Sans", "AlegreyaSans-Medium.woff2", 500),
    font("Alegreya Sans", "AlegreyaSans-Bold.woff2", 700),
    read("tokens.css"),
])

util, core = read("util.js"), read("core.js")
# O que o Web Worker recebe: utilitários + núcleo (o worker não enxerga o resto da página).
worker_source = json.dumps(util + "\n" + core).replace("</", "<\\/")
scripts = "\n".join([
    f"const WORKER_SOURCE = {worker_source};",
    util, read("labels.js"), read("levels.js"), read("deepen.js"), read("book-data.js"), read("book.js"), read("gente.js"), read("pgn.js"), read("import.js"), core, read("engine-client.js"), read("stockfish-client.js"), read("main.js"),
])
assert "</script" not in scripts.lower().replace("<\\/", ""), "texto </script> dentro do código"

html = read("index.html")
html = (html.replace("{{TEMA}}", read("tema.js")).replace("{{CSS}}", base_css + "\n" + read("style.css")).replace("{{SYMBOLS}}", read("pieces.svg"))
            .replace("{{WASM}}", base64.b64encode(wasm).decode()).replace("{{JS}}", scripts))
out = root / "xadrez.html"
out.write_text(html, encoding="utf-8", newline="\n")
(root.parent / "docs").mkdir(exist_ok=True)
(root.parent / "docs" / "jogar.html").write_text(html, encoding="utf-8", newline="\n")  # a página do GitHub Pages joga a mesma cópia
# As outras páginas do site usam as mesmas cores, fontes e tema do app.
for name in ("tokens.css", "tema.js"):
    shutil.copy(src / name, root.parent / "docs" / name)
shutil.copytree(src / "fonts", root.parent / "docs" / "fontes", dirs_exist_ok=True)
print(f"{out.relative_to(root.parent)}: {len(html) / 1024:.0f} KB (motor {len(wasm) / 1024:.0f} KB)")
