#!/usr/bin/env python3
"""Copia la matriz de bienes a Supabase (tabla `bienes`, supabase/09_bienes.sql).

La matriz sigue siendo el Excel de la administradora de bienes: manda él. Esto solo deja en
la base una copia de la mañana, para que cada AC vea los bienes de sus áreas al entrar.

    python3 scripts/copiar_bienes.py                 el robot: BIENES_URL, SUPABASE_URL y SUPABASE_SECRET_KEY
    python3 scripts/copiar_bienes.py --leer m.xlsx   sin subir nada: cuenta lo que copiaría

Reglas:
  · Las hojas y las columnas se reconocen por su rótulo, no por su posición: toda hoja con
    CODIGO y DESCRIPCIÓN en el encabezado es una hoja de bienes.
  · Cada fila va con sus encabezados tal cual: la página la lee con bienDesdeFilaFlow(), igual
    que cuando se abre el .xlsx. Lo único que se calcula aquí es la sigla del área, porque es
    lo que la base usa para decidir quién ve la fila; las abreviaturas viejas se leen de
    SIGLA_ALIAS en bienes/index.html, para que haya una sola lista.
  · No se copia el RUC del proveedor: es información privada (el de una persona natural es su
    cédula) y para ver los bienes no hace falta.
  · De la factura, el acta y la foto se copia el enlace de la celda, no el texto que se ve.
  · Un bien que ya no está en el Excel se borra de la copia, pero solo si se leyeron al menos
    FRENO bienes: una lectura rota no vacía la base.
"""
import io, os, re, sys, unicodedata
from datetime import date, datetime, timezone

FRENO = 100
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def norm_enc(s):
    s = unicodedata.normalize("NFD", str(s or ""))
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^A-Z0-9]+", " ", s.upper()).strip()


def alias_de_la_pagina():
    html = open(os.path.join(RAIZ, "bienes", "index.html"), encoding="utf-8").read()
    bloque = re.search(r"var SIGLA_ALIAS = \{(.*?)\};", html, re.S).group(1)
    return dict(re.findall(r"'([^']+)'\s*:\s*'([^']+)'", bloque))


def sigla_de_codigo(cod, ubicacion, alias):
    """La misma regla que siglaDeCodigo() de bienes/index.html (probar_bienes.js las compara)."""
    partes = [p for p in re.sub(r"\s+", "-", str(cod or "")).split("-") if p]
    s = partes[1] if len(partes) > 1 else ""
    if s.isdigit() and len(partes) > 2:   # «02 RPFMS-026-001-EO» deja la sigla en el bloque 1
        s = re.sub(r"^\d+", "", partes[0]) or partes[2]
    s = alias.get(s, s)
    if s == "RVSP" and "pambilar" in str(ubicacion or "").lower():
        s = "RVSEP"
    return s or "—"


def celda(v):
    if v is None:
        return None
    if isinstance(v, datetime):
        return v.date().isoformat()
    if isinstance(v, date):
        return v.isoformat()
    if isinstance(v, str):
        v = v.strip()
        if not v or re.fullmatch(r"#[¡A-ZÁÉÍÓÚ/0-9]+[!?]?", v):   # #REF!, #VALUE!, #N/A: fórmulas rotas
            return None
    return v


ENLACES = ("FACTURA DIGITAL", "ACTA ENTREGA", "FOTOGRAFIA")


def enlace(celda_xl):
    """La dirección a la que lleva la celda, o None. Al guardar, Excel deja los enlaces de OneDrive
    relativos a la carpeta del libro («../../../:b:/g/personal/…») o con el servidor del visor: lo que
    identifica al archivo es lo que va desde «:b:», y con eso se rehace la dirección."""
    if re.match(r"https?://", str(celda_xl.value or "").strip()):
        return None   # el texto ya es la dirección
    destino = (celda_xl.hyperlink.target if celda_xl.hyperlink else None) or ""
    m = re.search(r":[a-z]:/[gr]/personal/.+", destino.replace("\\", "/"))
    if m:
        return "https://fiasec-my.sharepoint.com/" + m.group(0)
    return destino if re.match(r"https://(?!usc-excel\.)", destino) else None


def leer(contenido):
    import openpyxl
    wb = openpyxl.load_workbook(io.BytesIO(contenido), data_only=True)   # sin read_only: ese modo no lee los enlaces
    alias, out, veces = alias_de_la_pagina(), [], {}
    for ws in wb.worksheets:
        filas = ws.iter_rows()
        cab = None
        for _ in range(10):
            f = next(filas, None)
            if f is None:
                break
            f = [c.value for c in f]
            n = [norm_enc(c) for c in f]
            if any(h.startswith("CODIGO") for h in n) and any(h.startswith("DESCRIPCION") for h in n):
                cab = (f, n)
                break
        if not cab:
            continue   # índices, notas: no es una hoja de bienes
        rotulos, n = cab
        i_cod = next(i for i, h in enumerate(n) if h.startswith("CODIGO"))
        i_ubi = next((i for i, h in enumerate(n) if h.startswith("UBICACION")), None)
        usar = [i for i, h in enumerate(n) if h and not h.startswith("RUC")]
        con_enlace = [i for i, h in enumerate(n) if h.startswith(ENLACES)]
        hoja = ws.title.strip()
        for celdas in filas:
            f = [c.value for c in celdas]
            for i in con_enlace:
                f[i] = enlace(celdas[i]) or f[i]
            cod = re.sub(r"[\n\r]+", " ", str(celda(f[i_cod]) or "")).strip()
            if not cod or re.match(r"ingrese sus datos", cod, re.I):
                continue
            datos = {str(rotulos[i]).strip(): celda(f[i]) for i in usar if celda(f[i]) is not None}
            k = (hoja, cod)
            veces[k] = veces.get(k, 0) + 1
            out.append(dict(clave=f"{hoja}|{cod}|{veces[k]}", codigo=cod, hoja=hoja, datos=datos,
                            sigla=sigla_de_codigo(cod, f[i_ubi] if i_ubi is not None else "", alias)))
    return out


def main():
    if len(sys.argv) == 3 and sys.argv[1] == "--leer":
        filas = leer(open(sys.argv[2], "rb").read())
        hojas = {}
        for f in filas:
            hojas[f["hoja"]] = hojas.get(f["hoja"], 0) + 1
        print(f"{len(filas)} bienes en {len({f['sigla'] for f in filas})} áreas:",
              ", ".join(f"{h} {n}" for h, n in hojas.items()))
        return

    import requests
    url = os.environ.get("BIENES_URL", "").strip()
    sb_url = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
    sb_key = os.environ.get("SUPABASE_SECRET_KEY", "").strip()
    if not (url and sb_url and sb_key):
        print("Sin BIENES_URL o sin la llave de Supabase: la matriz de bienes no se copia.")
        return
    if "download=1" not in url:   # descarga directa del enlace de OneDrive/SharePoint
        url += ("&" if "?" in url else "?") + "download=1"
    r = requests.get(url, timeout=120, allow_redirects=True)
    if r.status_code >= 300 or not r.content.startswith(b"PK"):
        sys.exit(f"ERROR: no se pudo bajar la matriz de bienes (HTTP {r.status_code}).")
    filas = leer(r.content)
    if len(filas) < FRENO:
        sys.exit(f"ERROR: solo {len(filas)} bienes en la matriz (el freno es {FRENO}). No se toca la base.")

    corrida = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S")
    h = {"apikey": sb_key, "Authorization": "Bearer " + sb_key}
    for i in range(0, len(filas), 500):
        lote = [dict(f, corrida=corrida) for f in filas[i:i + 500]]
        rs = requests.post(f"{sb_url}/rest/v1/bienes?on_conflict=clave", json=lote, timeout=60,
                           headers=dict(h, Prefer="resolution=merge-duplicates,return=minimal"))
        if rs.status_code >= 300:
            # Solo el estado y el código: el mensaje de una restricción trae la fila entera, y el registro es público.
            try:
                codigo = (rs.json() or {}).get("code")
            except ValueError:
                codigo = None
            sys.exit(f"ERROR: no se pudo copiar a Supabase (HTTP {rs.status_code}, código {codigo}).")
    rs = requests.delete(f"{sb_url}/rest/v1/bienes?corrida=neq.{corrida}", headers=h, timeout=60)
    if rs.status_code >= 300:
        sys.exit(f"ERROR: se copiaron los bienes, pero no se pudo quitar lo que ya no está (HTTP {rs.status_code}).")
    print(f"    Bienes: {len(filas)} copiados a Supabase.")


if __name__ == "__main__":
    main()
