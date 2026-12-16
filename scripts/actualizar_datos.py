# -*- coding: utf-8 -*-
"""
Robot de actualización del CRM de Contratos FAP.
Descarga el Excel maestro desde OneDrive (link secreto EXCEL_URL),
lee las hojas con nombre de año ("2026", "2027"…) y regenera crm/contratos_export.json.
El link de cada contrato va en la columna «Link» de su hoja de año; la hoja "Export",
si sigue en el libro, solo completa el de los contratos que aún no lo tienen ahí.

Y, si existe, la hoja "Registro de Calificaciones" -> crm/calificaciones_export.json
(cifrado). Es opcional: sin ella se publica exactamente lo de siempre.

Y, solo si existen los secretos de Supabase, los datos de los proveedores (hoja
"Proveedores" y columna RUC de las hojas de año) -> tabla proveedores_registro de la
base, que solo lee quien usa el Generador de Instrumentos (supabase/11_instrumentos.sql).
Ya no se publican en ningún archivo: el repositorio es público.
"""
import os, re, json, base64, datetime, sys
import requests, openpyxl
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

URL = os.environ.get("EXCEL_URL", "").strip()
if not URL:
    sys.exit("ERROR: falta el secreto EXCEL_URL en el repositorio.")

# Frase de acceso para cifrar los datos publicados. Es obligatoria: sin ella no
# publicamos, para no exponer nunca los contratos en texto plano.
DATA_KEY = os.environ.get("DATA_KEY", "").strip()
if not DATA_KEY:
    sys.exit("ERROR: falta el secreto DATA_KEY. No se publica en claro por seguridad. "
             "Añádelo en Settings → Secrets and variables → Actions.")

# La base nueva (Supabase). Opcional: sin los dos secretos el robot hace lo de siempre, y la
# hoja «Proveedores» ni se lee, porque su único destino es la base (ver leer_proveedores()).
SB_URL = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
SB_KEY = os.environ.get("SUPABASE_SECRET_KEY", "").strip()

ITER = 250000

def cifrar(plaintext_bytes, passphrase):
    """AES-256-GCM con clave derivada de la frase (PBKDF2-SHA256).
    Compatible con el descifrado WebCrypto del CLM y el CRM."""
    salt = os.urandom(16)
    iv = os.urandom(12)
    kdf = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=ITER)
    key = kdf.derive(passphrase.encode("utf-8"))
    ct = AESGCM(key).encrypt(iv, plaintext_bytes, None)  # ciphertext + tag de 16 bytes
    b = lambda x: base64.b64encode(x).decode("ascii")
    return {"fap_enc": 1, "kdf": "PBKDF2-SHA256", "iter": ITER,
            "salt": b(salt), "iv": b(iv), "ct": b(ct)}

# Forzar descarga directa en links de OneDrive/SharePoint
if "download=1" not in URL:
    URL += ("&" if "?" in URL else "?") + "download=1"

r = requests.get(URL, timeout=120, allow_redirects=True)
r.raise_for_status()
# La hora a la que se LEYÓ el Excel, no la que termina el robot: el CLM la compara
# con la hora en que una AC envió una calificación para saber si el Registro ya
# podía traerla (ver «calificacionRetirada» en clm/index.html).
LEIDO = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
if not r.content.startswith(b"PK"):
    sys.exit("ERROR: lo descargado no es un Excel. Revisa que el link de OneDrive "
             "sea 'Cualquier persona con el vínculo puede ver' y que apunte al archivo .xlsx.")

with open("/tmp/master.xlsx", "wb") as f:
    f.write(r.content)

wb = openpyxl.load_workbook("/tmp/master.xlsx", data_only=True)
# Una hoja por año («2026», «2027»…), todas con los mismos encabezados en la fila 2.
# Se leen todas: en enero conviven los contratos que se cierran y los que empiezan,
# y una hoja nueva se suma sola, sin tocar el robot. El año de cada contrato ya va
# en su número (FIAS-FAP-2027-001), así que no se publica ninguna llave nueva.
# Desde 2026: las hojas de años anteriores («2025», «2024»…) siguen en el libro con
# otras columnas y nunca se publicaron; leerlas detendría al robot.
DESDE_ANIO = 2026
HOJAS = sorted(n for n in wb.sheetnames if re.fullmatch(r"20\d\d", n.strip()) and int(n) >= DESDE_ANIO)
if not HOJAS:
    sys.exit("ERROR: el Excel no tiene ninguna hoja con nombre de año («2026», «2027»…). "
             "No se publica para no dañar los datos actuales.")

def columnas(ws):
    """Encabezados de una hoja de año y dónde está cada columna. Cada hoja se mide
    aparte: copiar la de 2026 y mover una columna en la de 2027 no rompe nada."""
    hdr = [str(c.value or "").strip().lower() for c in ws[2]]
    def col(*aliases):
        for a in aliases:
            for j, h in enumerate(hdr):
                if h == a or h.startswith(a):
                    return j
        return None
    C = dict(
        nro=col("nro. de contrato"), detalle=col("detalle del contrato"),
        area=col("área protegida"), cat=col("categoria del proceso"),
        monto=col("monto (incluido iva)"), inicio=col("fecha de inicio"),
        firma=col("fecha de firma"), fin=col("fecha de finalización"),
        tipo=col("tipo de contrato"), proveedor=col("nombre del proveedor"),
        plazo=col("plazo"), adenda=col("tiene adenda"),
        tipoAdenda=col("tipo de adenda"), modificacion=col("modificación", "modificacion"),
        firmaAdenda=col("fecha de firma2"),
        ac=col("administrador/a de contrato"), correo=col("correo electrónico ac"),
        montoTotal=col("valor o plazo total"),
        # Liquidación de los contratos cerrados
        fcierre=col("fecha de cierre"),
        liquidado=col("valor liquidado"),
        saldo=col("saldo no ejecutado", "saldo"),
        # El puente con el expediente. El número de contrato se asigna al final, así
        # que nada lo ata a la carpeta donde se elaboró: esa correspondencia solo la
        # sabe quien la vivió, y estas dos columnas son donde se escribe.
        #  · carpeta        -> "Numero de carpeta interna" en cada hoja de año
        #  · codigoProceso  -> el código del expediente de la AC (RPFCH-2026-007)
        carpeta=col("numero de carpeta", "número de carpeta", "n.º de carpeta",
                    "carpeta interna", "carpeta"),
        codigoProceso=col("codigoproceso", "código del proceso", "codigo del proceso"),
        # El link del contrato firmado, en su propia fila: así un contrato nuevo no
        # obliga a añadir otra fila a «Export», y el link se mueve con el contrato
        # si la tabla se ordena (en «Export» va escrito junto a una fórmula fija).
        link=col("link", "enlace"),
    )
    estado_cols = [j for j, h in enumerate(hdr) if "estado" in h and "gesti" in h] \
                  or [j for j, h in enumerate(hdr) if "estado" in h]
    return hdr, C, estado_cols

# La hoja Export de antes: fórmulas que copian la 2026 fila por fila más el link
# escrito a mano. Solo completa el link de lo que no lo trae en su hoja de año.
exp = {}
if "Export" in wb.sheetnames:
    for row in wb["Export"].iter_rows(min_row=2, values_only=True):
        if row and row[0]:
            link = str(row[14]).strip() if len(row) > 14 and row[14] and "http" in str(row[14]) else None
            estado = str(row[13] or "").strip() if len(row) > 13 else ""
            exp[str(row[0]).strip()] = {"link": link, "estado": estado}

def enlace(c):
    """El link de una celda: el texto, si es una dirección, o el destino de un
    hipervínculo insertado con otro texto («Ver contrato»)."""
    for v in (c.value, c.hyperlink and c.hyperlink.target):
        if v and "http" in str(v):
            return str(v).strip()
    return None

def iso(v):
    if isinstance(v, (datetime.datetime, datetime.date)):
        return v.strftime("%Y-%m-%d")
    if isinstance(v, str):
        m = re.match(r"(\d{4})-(\d{2})-(\d{2})", v.strip())
        if m:
            return m.group(0)
        # Una fecha escrita a mano, que Excel guarda como texto: 31/12/2026 o 31-12-2026.
        m = re.fullmatch(r"(\d{1,2})[/-](\d{1,2})[/-](\d{4})", v.strip())
        if m:
            try:
                return datetime.date(int(m[3]), int(m[2]), int(m[1])).isoformat()
            except ValueError:
                return None
    return None

def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None

def val(row, key):
    """Lee una columna opcional de la hoja que se está leyendo (C es la suya):
    None si el Excel no la tiene (no rompe el robot)."""
    j = C.get(key)
    if j is None or j >= len(row):
        return None
    return row[j]

def num2(v):
    """Número redondeado a 2 decimales (el Excel arrastra colas como 0.6799999998)."""
    n = num(v)
    return None if n is None else round(n, 2)

def texto(v):
    """Un código que se escribe a mano. La carpeta «47» llega desde Excel como
    número y publicarla como «47.0» rompería la búsqueda en el CLM."""
    if v is None:
        return None
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).strip() or None

# ---------------------------------------------------------------------------
# «Registro de Calificaciones»: hoja OPCIONAL del Excel maestro donde un flujo de
# Power Automate agrega la fila de cada calificación que una AC confirma en el CLM
# (plan/FLUJO_CALIFICACIONES.md). Es lo que permite
# que una calificación hecha en una computadora apague la alerta en todas.
# Como con las columnas de arriba: si no está (o no se entiende) se avisa y se
# publica exactamente lo mismo que antes.
#
# De esa hoja se publica solo lo necesario —n.º de contrato, fecha, puntajes y la
# observación—: ni el nombre del proveedor ni ningún dato suyo. Y el registro del
# robot (público, como el repositorio) dice solo cuántas filas, nunca cuáles.
# ---------------------------------------------------------------------------
def encabezado(ws, *palabras, filas=8):
    """La fila de encabezado de una hoja que lleva un título o una nota arriba:
    la primera, entre las primeras `filas`, que tenga una celda por palabra."""
    for i, row in enumerate(ws.iter_rows(min_row=1, max_row=filas, values_only=True), 1):
        celdas = [str(c or "").strip().lower() for c in row]
        if all(any(c == p or c.startswith(p) for c in celdas) for p in palabras):
            return i, celdas
    return None, None

def columna(celdas, *alias):
    for a in alias:
        for j, h in enumerate(celdas):
            if h == a or h.startswith(a):
                return j
    return None

def celda(row, j):
    return row[j] if j is not None and j < len(row) else None

def limpio(v):
    """Texto de una celda, sin espacios de más; None si está vacía."""
    t = re.sub(r"\s+", " ", str(v)).strip() if v is not None else ""
    return t or None

def num_es(v):
    """Número de una celda que puede venir como texto con coma decimal, que es
    como queda una fila que alguien escribió o corrigió a mano en la tabla."""
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return float(v)
    t = re.sub(r"[\s%]", "", str(v or ""))
    if not t:
        return None
    if "," in t:
        t = t.replace(".", "").replace(",", ".")
    return num(t)

def leer_calificaciones(wb):
    """Las filas de «Registro de Calificaciones», o None si la hoja no existe
    (que no es lo mismo que existir vacía: sin hoja no se publica el archivo y el
    CLM sabe que todavía no hay Registro)."""
    hoja = next((n for n in wb.sheetnames if n.strip().lower() == "registro de calificaciones"), None)
    if hoja is None:
        return None
    ws = wb[hoja]
    i, h = encabezado(ws, "nro", "puntaje")
    if i is None:
        print("AVISO: la hoja «Registro de Calificaciones» no tiene las columnas «Nro. Contrato» "
              "y «PUNTAJE TOTAL» en sus primeras filas: no se publica ninguna calificación.")
        return None
    cn = columna(h, "nro. contrato", "nro contrato", "n.º contrato", "nro")
    cf = columna(h, "fecha evaluación", "fecha evaluacion", "fecha")
    ct = columna(h, "puntaje")
    # Los cuatro aportes del indicador (ya ponderados: «Calidad (40%)» va de 0 a 40)
    ci = [columna(h, "calidad"), columna(h, "plazo"), columna(h, "atención", "atencion"),
          columna(h, "cump", "contractual")]
    co = columna(h, "observ")
    filas, malas = [], 0
    for row in ws.iter_rows(min_row=i + 1, values_only=True):
        nro = limpio(celda(row, cn))
        if not nro or "FIAS" not in nro.upper():
            continue
        score = num_es(celda(row, ct))
        if score is None or not 0 <= score <= 100:
            malas += 1
            continue
        d = {"nro": nro, "score": round(score, 2)}
        f = iso(celda(row, cf))
        if f:
            d["fecha"] = f
        ap = [num_es(celda(row, j)) for j in ci]
        if all(a is not None for a in ap):
            d["aportes"] = [round(a, 2) for a in ap]
        obs = limpio(celda(row, co))
        if obs:
            d["obs"] = obs
        filas.append(d)
    if malas:
        print(f"AVISO: {malas} fila(s) de «Registro de Calificaciones» sin un puntaje entre 0 y 100: "
              "no se publican.")
    return filas

calificaciones = leer_calificaciones(wb)

# ---------------------------------------------------------------------------
# Proveedores: cédula o RUC, representante, correo y dirección, para las
# contrapartes del Generador de Instrumentos. Son datos privados (el RUC de una
# persona natural es su cédula), así que:
#  · sin los secretos de Supabase no se lee nada;
#  · van solo a la base (proveedores_registro), que los da únicamente a quien está en
#    acceso_instrumentos; antes iban cifrados a un archivo de un repositorio público;
#  · contratos_export.json no cambia ni un byte;
#  · el registro del robot (público) dice cuántos, nunca cuáles.
# Las columnas se buscan por su rótulo y todas son opcionales menos el nombre.
# ---------------------------------------------------------------------------
def plano(v):
    t = str(v or "").lower()
    for a, b in (("á", "a"), ("é", "e"), ("í", "i"), ("ó", "o"), ("ú", "u"), ("ü", "u"), ("ñ", "n")):
        t = t.replace(a, b)
    return re.sub(r"[^a-z0-9]+", " ", t).strip()

ALIAS_PROV = {
    "nombre": ("proveedor", "nombre del proveedor", "razon social", "nombre o razon social", "nombre", "contratista"),
    "identificacion": ("ruc", "ruc ci", "ruc cedula", "cedula", "cedula ruc", "ci", "identificacion",
                       "numero de identificacion", "n de identificacion"),
    "representante": ("representante legal", "representante"),
    "email": ("correo electronico", "correo", "email", "e mail", "mail"),
    "direccion": ("direccion", "domicilio"),
}
# Un rótulo que nombra a otra persona no es del proveedor: «Correo electrónico AC»,
# «Cédula del representante».
NO_PROV = {
    "nombre": re.compile(r"\b(representante|administrador|ac|area|contacto|banco)\b"),
    "identificacion": re.compile(r"\b(representante|administrador|ac)\b"),
    "representante": re.compile(r"\b(cedula|ruc|correo|ci)\b"),
    "email": re.compile(r"\b(administrador|ac)\b"),
    "direccion": re.compile(r"\b(administrador|ac)\b"),
}

def columna_prov(celdas, campo, usadas=()):
    mejor, puntos = None, 0
    for j, h in enumerate(celdas):
        h = plano(h)
        if not h or j in usadas or NO_PROV[campo].search(h):
            continue
        p = 0
        for a in ALIAS_PROV[campo]:
            if h == a:
                p = max(p, 3)
            elif h.startswith(a + " "):
                p = max(p, 2)
        if p > puntos:
            mejor, puntos = j, p
    return mejor

def identificacion(v):
    """Excel guarda la cédula como número: le quita el cero inicial y a veces la
    escribe como 1792212502001.0. Con 9 o 12 dígitos solo puede faltar ese cero."""
    if v is None:
        return None
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    t = re.sub(r"[\s.\-]", "", str(v).strip())
    if not t:
        return None
    if t.isdigit() and len(t) in (9, 12):
        t = "0" + t
    return t

def leer_proveedores(wb):
    """Lista de proveedores [{nombre, identificacion, ...}] o None si no hay de dónde."""
    lista, por_clave, choques = [], {}, 0
    def poner(d):
        nonlocal choques
        k = plano(d.get("nombre"))
        if not k:
            return
        if k not in por_clave:
            por_clave[k] = {"nombre": d["nombre"]}
            lista.append(por_clave[k])
        p = por_clave[k]
        for c in ("identificacion", "representante", "email", "direccion"):
            v = d.get(c)
            if not v:
                continue
            if not p.get(c):
                p[c] = v
            elif c == "identificacion" and p[c] != v:
                choques += 1

    hubo = False
    hoja = next((n for n in wb.sheetnames if plano(n) == "proveedores"), None)
    if hoja is not None:
        ws_p = wb[hoja]
        enc = None
        for i, row in enumerate(ws_p.iter_rows(min_row=1, max_row=10, values_only=True), 1):
            celdas = list(row)
            jn = columna_prov(celdas, "nombre")
            ji = columna_prov(celdas, "identificacion", (jn,)) if jn is not None else None
            if jn is not None and ji is not None:
                usadas = {jn, ji}
                cols = {"nombre": jn, "identificacion": ji}
                for c in ("representante", "email", "direccion"):
                    j = columna_prov(celdas, c, usadas)
                    if j is not None:
                        cols[c] = j; usadas.add(j)
                enc = (i, cols)
                break
        if enc is None:
            print("AVISO: la hoja «Proveedores» no tiene, en sus primeras filas, una columna con el "
                  "nombre del proveedor y otra con el RUC o la cédula: no se lee.")
        else:
            hubo = True
            i, cols = enc
            for row in ws_p.iter_rows(min_row=i + 1, values_only=True):
                d = {c: limpio(celda(row, j)) for c, j in cols.items()}
                d["identificacion"] = identificacion(celda(row, cols["identificacion"]))
                if d["nombre"]:
                    poner(d)

    # «El RUC va en la fila del contrato»: si una hoja de año tiene esa columna, también cuenta.
    for hoja in HOJAS:
        hdr_h, C_h, _ = columnas(wb[hoja])
        j_ruc = next((j for j, h in enumerate(hdr_h) if plano(h) in ("ruc", "ruc ci", "ruc cedula", "cedula ruc", "cedula")
                      or plano(h).startswith("ruc ")), None)
        if j_ruc is None:
            continue
        hubo = True
        for row in wb[hoja].iter_rows(min_row=3, values_only=True):
            nombre = limpio(celda(row, C_h["proveedor"]))
            ruc = identificacion(celda(row, j_ruc))
            if nombre and ruc:
                poner({"nombre": nombre, "identificacion": ruc})

    if not hubo:
        print("AVISO: el Excel no tiene la hoja «Proveedores» ni una columna RUC en las hojas de año: "
              "no se copia nada de proveedores.")
        return None
    if choques:
        print(f"AVISO: {choques} proveedor(es) aparecen con dos RUC distintos: se publica el primero.")
    return lista

proveedores = leer_proveedores(wb) if SB_URL and SB_KEY else None

out = []
# Celdas con algo escrito que no se pudo leer como fecha o como monto. Antes se
# publicaban vacías sin avisar, y un contrato sin fecha de fin no da alerta de
# vencimiento. El aviso dice la fila del Excel, nunca el dato.
ilegibles = {}
def leida(valor, crudo, columna, fila, hoja):
    if valor is None and crudo is not None and str(crudo).strip():
        ilegibles.setdefault((hoja, columna), []).append(fila)
    return valor

# Columnas sin las que una fila no se puede publicar. A una hoja nueva mal copiada
# (encabezados en otra fila, una columna renombrada) se le dice qué le falta, en vez
# de publicar a medias: el CLM avisa en ámbar si la base no se actualiza.
OBLIGATORIAS = ("nro", "detalle", "area", "cat", "monto", "montoTotal", "inicio", "firma", "fin", "tipo",
                "proveedor", "plazo", "adenda", "tipoAdenda", "modificacion", "firmaAdenda", "ac", "correo")
vistos, repetidos, sin_liquidacion = set(), 0, {}
for hoja in HOJAS:
    hdr, C, estado_cols = columnas(wb[hoja])
    falta = [k for k in OBLIGATORIAS if C[k] is None]
    if falta and not any("FIAS" in str(v or "").upper() for row in wb[hoja].iter_rows(min_row=3, values_only=True) for v in row):
        # Una hoja recién creada, todavía sin encabezados ni contratos: no frena a las demás.
        print(f"AVISO: la hoja «{hoja}» todavía no tiene encabezados ni contratos: se salta.")
        continue
    if falta:
        sys.exit(f"ERROR: a la hoja «{hoja}» le faltan columnas en la fila 2: {', '.join(falta)}. "
                 "Copia los encabezados de la hoja del año anterior. No se publica nada.")
    sin_liq = [k for k in ("fcierre", "liquidado", "saldo") if C.get(k) is None]
    if sin_liq:
        sin_liquidacion[hoja] = (sin_liq, [h for h in hdr if h])
    for fila, row in enumerate(wb[hoja].iter_rows(min_row=3, values_only=True), start=3):
        correo, nro = row[C["correo"]], row[C["nro"]]
        if not correo or "@" not in str(correo):
            continue
        if not nro or "FIAS" not in str(nro).upper():
            continue
        nro = str(nro).strip()
        if nro in vistos:   # la misma fila copiada en dos hojas: se publica una vez
            repetidos += 1
            continue
        vistos.add(nro)
        e = exp.get(nro, {})
        plazo = row[C["plazo"]]
        if isinstance(plazo, (datetime.date, datetime.datetime)):
            plazo = iso(plazo)
        d = dict(
            nro=nro,
            detalle=row[C["detalle"]] or "",
            area=row[C["area"]] or "",
            cat=row[C["cat"]] or "",
            monto=leida(num(row[C["monto"]]), row[C["monto"]], "Monto (incluido IVA)", fila, hoja) or 0,
            montoTotal=num(row[C["montoTotal"]]),
            cerrado=any("cerrad" in str(row[j] or "").lower() for j in estado_cols)
                    or "cerrad" in e.get("estado", "").lower(),
            inicio=leida(iso(row[C["inicio"]]), row[C["inicio"]], "Fecha de inicio", fila, hoja),
            firma=leida(iso(row[C["firma"]]), row[C["firma"]], "Fecha de firma", fila, hoja),
            fin=leida(iso(row[C["fin"]]), row[C["fin"]], "Fecha de finalización", fila, hoja),
            tipo=row[C["tipo"]] or "",
            proveedor=str(row[C["proveedor"]] or "").strip(),
            plazo=plazo,
            adenda=row[C["adenda"]] or "",
            tipoAdenda=(str(row[C["tipoAdenda"]] or "").strip() or None),
            modificacion=(str(row[C["modificacion"]] or "").strip() or None),
            firmaAdenda=iso(row[C["firmaAdenda"]]),
            ac=str(row[C["ac"]] or "").strip(),
            correo=str(correo).strip(),
            link=(C["link"] is not None and enlace(wb[hoja].cell(fila, C["link"] + 1))) or e.get("link"),
            fcierre=iso(val(row, "fcierre")),
            liquidado=num2(val(row, "liquidado")),
            saldo=num2(val(row, "saldo")),
            carpeta=texto(val(row, "carpeta")),
            codigoProceso=texto(val(row, "codigoProceso")),
        )
        out.append(d)

if len(out) < 10:
    sys.exit(f"ERROR: solo se leyeron {len(out)} contratos; algo cambió en el Excel. "
             "No se publica para no dañar los datos actuales.")

plaintext = json.dumps(out, ensure_ascii=False, default=str).encode("utf-8")
sobre = cifrar(plaintext, DATA_KEY)
# Cuándo corrió el robot, en claro y fuera del cifrado: no es un dato de ningún
# contrato. Con él el CLM dice «actualizada hoy 06:31» y, si el robot deja de
# correr, avisa en ámbar en vez de presentar como viva una base de hace días.
sobre["generado"] = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
with open("crm/contratos_export.json", "w", encoding="utf-8") as f:
    json.dump(sobre, f, ensure_ascii=False)

# El registro va en su propio archivo, cifrado igual: así contratos_export.json no
# cambia de forma (lo leen el CRM, el CLM, Instrumentos y las renovaciones, que
# esperan una lista de contratos) y el archivo solo existe cuando existe la hoja.
if calificaciones is not None:
    sobre_c = cifrar(json.dumps(calificaciones, ensure_ascii=False).encode("utf-8"), DATA_KEY)
    sobre_c["generado"] = LEIDO
    with open("crm/calificaciones_export.json", "w", encoding="utf-8") as f:
        json.dump(sobre_c, f, ensure_ascii=False)

for (hoja, columna), filas in ilegibles.items():
    print(f"AVISO: «{columna}» no se pudo leer en {len(filas)} fila(s) de la hoja {hoja} "
          f"(filas {', '.join(map(str, filas))}): se publica vacía. Escríbela como fecha o número de Excel.")

for hoja, (faltan, encabezados) in sin_liquidacion.items():
    print(f"AVISO: no encontré en la hoja {hoja} las columnas de liquidación:", ", ".join(faltan))
    print("       Encabezados disponibles (fila 2):", encabezados)
if repetidos:
    print(f"AVISO: {repetidos} contrato(s) aparecen en más de una hoja de año: se publica la fila de la primera.")

print(f"OK: {len(out)} contratos publicados (cifrados) de las hojas {', '.join(HOJAS)}, "
      f"{sum(1 for c in out if c['link'])} con link, "
      f"{sum(1 for c in out if c['cerrado'])} cerrados, "
      f"{sum(1 for c in out if c['liquidado'] is not None)} con liquidación, "
      f"{sum(1 for c in out if c['carpeta'])} con carpeta interna.")

if calificaciones is not None:
    print(f"    Registro de Calificaciones: {len(calificaciones)} fila(s) publicadas.")

# ---------------------------------------------------------------------------
# Copia a Supabase (la base nueva). Solo si están los dos secretos; sin ellos el
# robot hace exactamente lo de siempre. Va al final, cuando los archivos ya están
# escritos: si Supabase falla, el CLM de siempre se actualiza igual.
#
# Solo actualiza `contratos` y `registro_calificaciones` (lo que viene del Excel). Lo que hacen las
# administradoras en el CLM vive en otras tablas (seguimiento, solicitudes,
# bitacora) y esto no lo toca. Tampoco borra: un contrato que desaparece del
# Excel se queda en la base (mejor eso que borrar por error).
# shortcut: el Excel manda sobre la base; cuando se corrijan contratos en la base
# (y no en el Excel), esta copia tiene que dejar de pisarlos.
#
# La llave secreta salta las reglas de la base: vive solo en los secretos de
# GitHub y nunca se imprime. Del error de Supabase se imprime solo el estado HTTP y
# el código, nunca el mensaje: el de una restricción incumplida trae la fila entera.
# ---------------------------------------------------------------------------
def a_supabase(c):
    tipo = str(c["tipo"] or "").strip()
    return dict(
        nro=c["nro"], detalle=texto(c["detalle"]) or "(sin detalle)", area=texto(c["area"]) or "(sin área)",
        cat=texto(c["cat"]), monto=c["monto"] or 0, monto_total=c["montoTotal"],
        inicio=c["inicio"], firma=c["firma"], fin=c["fin"],
        tipo=tipo if tipo in ("Nuevo", "Renovación") else None,
        proveedor=c["proveedor"] or "(sin proveedor)", ac=c["ac"] or None, correo=c["correo"].lower(),
        carpeta=c["carpeta"], codigo_proceso=c["codigoProceso"], link=c["link"],
        estado="Cerrado" if c["cerrado"] else "Activo", plazo=texto(c["plazo"]),
        adenda=texto(c["adenda"]), tipo_adenda=c["tipoAdenda"], modificacion=c["modificacion"],
        firma_adenda=c["firmaAdenda"], fcierre=c["fcierre"], liquidado=c["liquidado"], saldo=c["saldo"])

if SB_URL and SB_KEY:
    estado, codigo = None, None
    try:
        rs = requests.post(f"{SB_URL}/rest/v1/contratos?on_conflict=nro", json=[a_supabase(c) for c in out], timeout=60,
                           headers={"apikey": SB_KEY, "Prefer": "resolution=merge-duplicates,return=minimal"})
        estado = rs.status_code
        if estado >= 300:
            try:
                codigo = (rs.json() or {}).get("code")
            except ValueError:
                pass
    except requests.RequestException as e:
        codigo = type(e).__name__
    # El Registro de Calificaciones va entero en una sola fila (supabase/10_…sql): reemplazarla
    # de una vez es lo que el archivo hacía, y el CLM nunca lo ve a medio escribir.
    if calificaciones is not None and estado is not None and estado < 300:
        try:
            rs = requests.post(f"{SB_URL}/rest/v1/registro_calificaciones?on_conflict=id", timeout=60,
                               json=[{"id": 1, "generado": LEIDO, "filas": calificaciones}],
                               headers={"apikey": SB_KEY, "Prefer": "resolution=merge-duplicates,return=minimal"})
            estado = rs.status_code
            if estado >= 300:
                try:
                    codigo = (rs.json() or {}).get("code")
                except ValueError:
                    pass
        except requests.RequestException as e:
            estado, codigo = None, type(e).__name__
        if estado is not None and estado < 300:
            print(f"    Supabase: Registro de Calificaciones copiado ({len(calificaciones)} fila(s)).")
    # Los proveedores con su RUC, igual: una sola fila que se reemplaza entera (supabase/11_…sql).
    if proveedores is not None and estado is not None and estado < 300:
        try:
            rs = requests.post(f"{SB_URL}/rest/v1/proveedores_registro?on_conflict=id", timeout=60,
                               json=[{"id": 1, "generado": LEIDO, "filas": proveedores}],
                               headers={"apikey": SB_KEY, "Prefer": "resolution=merge-duplicates,return=minimal"})
            estado = rs.status_code
            if estado >= 300:
                try:
                    codigo = (rs.json() or {}).get("code")
                except ValueError:
                    pass
        except requests.RequestException as e:
            estado, codigo = None, type(e).__name__
        if estado is not None and estado < 300:
            print(f"    Supabase: {len(proveedores)} proveedores copiados, "
                  f"{sum(1 for p in proveedores if p.get('identificacion'))} con cédula o RUC "
                  "(solo los lee quien usa el Generador de Instrumentos).")
    if estado is not None and estado < 300:
        print(f"    Supabase: {len(out)} contratos copiados a la base nueva.")
    else:
        print(f"AVISO: no se pudo copiar a Supabase (HTTP {estado}, código {codigo}). El archivo de siempre sí se publicó.")
        # Una marca para que el paso final del workflow quede en rojo y GitHub avise.
        with open(os.path.join(os.environ.get("RUNNER_TEMP") or "/tmp", "supabase_fallo"), "w") as f:
            f.write(str(estado))
