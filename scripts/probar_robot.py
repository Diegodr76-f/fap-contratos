# -*- coding: utf-8 -*-
"""
Comprobaciones del robot (scripts/actualizar_datos.py).

El robot corre una vez al día contra un Excel que es de otra persona y se
reordena, y publica los datos que usan el CRM, el CLM, Instrumentos y las
renovaciones. Esto lo ejercita de verdad: arma Excels de mentira con openpyxl,
los sirve en local, corre el robot como lo corre el workflow y descifra lo que
publica. Lo que importa de la hoja opcional «Registro de Calificaciones»: SIN
ella se publica exactamente lo que se publicaba antes, y CON ella no se adivina
nada. Y que la hoja «Proveedores», con el RUC de cada proveedor, solo se lee si
existen los secretos de Supabase y va SOLO a la base (proveedores_registro), nunca a un
archivo del repositorio, que es público: el RUC es información privada (el de una
persona natural es su cédula) y solo lo usa el Generador.

Uso (necesita lo mismo que el workflow que corre el robot):
    pip install openpyxl requests cryptography
    python3 scripts/probar_robot.py

Sale con código 1 si algo falla, para poder colgarlo de un workflow.
"""
import base64, datetime, functools, http.server, json, os, shutil, subprocess, sys, tempfile, threading

try:
    import openpyxl
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
except ImportError as e:
    sys.exit(f"Falta una dependencia de la prueba ({e.name}). Instálala con:\n"
             "    pip install openpyxl requests cryptography")

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROBOT = os.path.join(RAIZ, "scripts", "actualizar_datos.py")
CLAVE = "frase-de-prueba"

fallos = pruebas = 0
def ok(cond, msg, extra=None):
    global fallos, pruebas
    pruebas += 1
    if cond:
        print("  ✓ " + msg)
    else:
        fallos += 1
        print("  ✗ " + msg + (f"  → {extra}" if extra is not None else ""))
def seccion(t):
    print("\n" + t)

# Las llaves que el robot publicaba ANTES de las hojas opcionales. Si alguien
# añade una llave a todos los contratos, esta lista lo dice.
LLAVES_DE_SIEMPRE = {
    "nro", "detalle", "area", "cat", "monto", "montoTotal", "cerrado", "inicio", "firma", "fin",
    "tipo", "proveedor", "plazo", "adenda", "tipoAdenda", "modificacion", "firmaAdenda", "ac",
    "correo", "link", "fcierre", "liquidado", "saldo", "carpeta", "codigoProceso"}

ENCABEZADO_2026 = [
    "Ítem", "Nro. DE CONTRATO", "DETALLE DEL CONTRATO", "Área Protegida",
    "CATEGORIA DEL PROCESO/ BIEN O SERVICIO", "Monto (incluido IVA)", "Fecha de inicio",
    "FECHA DE FIRMA", "FECHA DE FINALIZACIÓN", "TIPO DE CONTRATO", "Nombre del Proveedor ",
    "PLAZO", "Tiene adenda", "Tipo de adenda", "Modificación", "Fecha de firma2",
    "Valor o plazo total ", "Administrador/a de contrato", "Correo electrónico AC",
    "Estado de Gestión", "Fecha de cierre", "Valor liquidado", "Saldo no ejecutado",
    "Numero de carpeta interna"]

PROVEEDORES = ["Servitec S.A.", "RIVERJARDÍN CÍA. LTDA.", "Lucila Eloina Valverde Guevara",
               "Sin Fila Proveedor", "Repetido Uno", "Doce Digitos"]

def libro(proveedores=None, registro=None, ruc_2026=None, encabezado_prov=None):
    """Un Excel maestro de mentira: 12 contratos en «2026» y, si se piden, las hojas opcionales.
    ruc_2026: {n.º de fila 1-12: RUC} para añadir a «2026» la columna «RUC» de la fila del contrato."""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "2026"
    ws.append(["CONTROL DE CONTRATOS"])
    ws.append(ENCABEZADO_2026 + (["RUC"] if ruc_2026 is not None else []))
    for i in range(1, 13):
        ws.append([i, f"FIAS-FAP-2026-{i:03d}", f"Servicio {i}", "Parque Nacional Cotopaxi", "Mantenimiento",
                   1000 + i, datetime.datetime(2026, 1, 1), datetime.datetime(2026, 1, 5),
                   datetime.datetime(2026, 12, 31), "Nuevo", PROVEEDORES[i % len(PROVEEDORES)], 360,
                   "No", "N/A", "N/A", "N/A", 1000 + i, "Ana Pérez", "ana@fias.org.ec", "Activo",
                   None, None, None, 40 + i] + ([ruc_2026.get(i)] if ruc_2026 is not None else []))
    if proveedores is not None:
        p = wb.create_sheet("Proveedores")
        p["A1"] = "Se llena sola desde la hoja «2026». No escribas nada aquí: el RUC va en la fila del contrato."
        p.append([])
        p.append(encabezado_prov or ["Proveedor", "RUC", "Actividad económica", "Última verificación", "Resultado", "Contratos"])
        for fila in proveedores:
            p.append(fila)
    if registro is not None:
        r = wb.create_sheet("Registro de Calificaciones")
        r["A1"] = "Registro de calificaciones de proveedores"
        r.append(["Nro. Contrato", "Nombre Proveedor", "Área Protegida", "Categoría", "Administrador/a AC",
                  "Fecha Evaluación", "Calidad (40%)", "Plazo (30%)", "Atención (5%)",
                  "Cump. Contractual (25%)", "PUNTAJE TOTAL", "RESULTADO", "Elegible Futuros Proc.",
                  "Observaciones"])
        for fila in registro:
            r.append(fila)
    return wb

def descifrar(ruta, frase=CLAVE):
    with open(ruta, encoding="utf-8") as f:
        env = json.load(f)
    b = base64.b64decode
    clave = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=b(env["salt"]),
                       iterations=env["iter"]).derive(frase.encode("utf-8"))
    return json.loads(AESGCM(clave).decrypt(b(env["iv"]), b(env["ct"]), None).decode("utf-8")), env

class Silencioso(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

class SupabaseFalso(http.server.BaseHTTPRequestHandler):
    """Hace de Supabase: anota lo que le llega y responde lo que se le pida."""
    recibido, responde = [], (201, b"")
    def do_POST(self):
        cuerpo = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        SupabaseFalso.recibido.append((self.path, dict(self.headers), json.loads(cuerpo or b"null")))
        codigo, texto = SupabaseFalso.responde
        self.send_response(codigo); self.send_header("Content-Type", "application/json"); self.end_headers()
        self.wfile.write(texto)
    def log_message(self, *a):
        pass

ULTIMA = {}   # lo que dejó la última corrida que no cabe en la tupla: la ruta de los proveedores

def correr(wb, tmp, supa=None):
    """Corre el robot contra ese Excel. Devuelve (salida, contratos, registro o None).
    Con supa=(url, llave), como si existieran los secretos de Supabase."""
    servir = os.path.join(tmp, "servir"); trabajo = os.path.join(tmp, "trabajo")
    for d in (servir, trabajo):
        shutil.rmtree(d, ignore_errors=True); os.makedirs(d)
    os.makedirs(os.path.join(trabajo, "crm"))
    wb.save(os.path.join(servir, "maestro.xlsx"))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0),
                                          functools.partial(Silencioso, directory=servir))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        # El entorno de quien corre la prueba, menos los proxies: el robot habla con
        # un servidor en esta misma máquina y un proxy corporativo lo estorbaría.
        env = {k: v for k, v in os.environ.items() if k.lower() not in ("http_proxy", "https_proxy", "all_proxy")}
        env.update({"DATA_KEY": CLAVE, "EXCEL_URL": f"http://127.0.0.1:{srv.server_address[1]}/maestro.xlsx",
                    "NO_PROXY": "127.0.0.1,localhost", "no_proxy": "127.0.0.1,localhost"})
        env.pop("PROVEEDORES_KEY", None)
        for k in ("SUPABASE_URL", "SUPABASE_SECRET_KEY"):
            env.pop(k, None)
        env["RUNNER_TEMP"] = trabajo
        if supa:
            env["SUPABASE_URL"], env["SUPABASE_SECRET_KEY"] = supa
        p = subprocess.run([sys.executable, ROBOT], cwd=trabajo, env=env, capture_output=True, text=True, timeout=120)
    finally:
        srv.shutdown()
    salida = p.stdout + p.stderr
    if p.returncode != 0:
        print("    (el robot salió con error)\n" + salida)
        return salida, None, None
    contratos, _ = descifrar(os.path.join(trabajo, "crm", "contratos_export.json"))
    ULTIMA["proveedores"] = os.path.join(trabajo, "instrumentos", "proveedores_export.json")
    ULTIMA["trabajo"] = trabajo
    ULTIMA["marca_supabase"] = os.path.exists(os.path.join(trabajo, "supabase_fallo"))
    reg = os.path.join(trabajo, "crm", "calificaciones_export.json")
    return salida, contratos, (descifrar(reg)[0] if os.path.exists(reg) else None)

tmp = tempfile.mkdtemp(prefix="probar_robot_")
try:
    # ------------------------------------------------------------ 1
    seccion("1 · Sin las hojas opcionales se publica exactamente lo de siempre")
    salida, base, reg = correr(libro(), tmp)
    ok(base is not None and len(base) == 12, "el robot publica los 12 contratos", len(base or []))
    ok(all(set(c) == LLAVES_DE_SIEMPRE for c in base or []),
       "cada contrato lleva las mismas llaves de siempre, ni una más",
       sorted(set().union(*[set(c) for c in base or []]) ^ LLAVES_DE_SIEMPRE))
    ok(reg is None, "y no aparece calificaciones_export.json")
    ok("Proveedores:" not in salida and "Registro de Calificaciones:" not in salida,
       "tampoco hay resumen de las hojas que no están")

    # ------------------------------------------------------------ 2
    seccion("2 · Sin los secretos de Supabase, la hoja «Proveedores» ni se lee")
    ver = datetime.datetime(2026, 10, 26)
    hoja = [["Servitec S.A.", 1792212502001, "Venta al por mayor", ver, "Activo", 2],
            ["RIVERJARDÍN CÍA. LTDA.", "0992123456001", "Combustibles", ver, None, 2]]
    salida, con, reg = correr(libro(proveedores=hoja, ruc_2026={1: "1792212502001"}), tmp)
    ok(con == base, "con la hoja «Proveedores» y una columna RUC en «2026» se publica exactamente lo mismo que sin ellas")
    ok(reg is None and not os.path.exists(ULTIMA["proveedores"]), "y no aparece ningún archivo nuevo")
    ok("1792212502001" not in salida and "0992123456001" not in salida and "proveedores" not in salida.lower(),
       "ni el registro del robot menciona un RUC, ni a los proveedores")

    # ------------------------------------------------------------ 3
    seccion("3 · Con Supabase: los proveedores van solo a la base, nunca a un archivo")
    hoja = [["Servitec S.A.", 1792212502001, "Rosa Prueba", "servitec@ejemplo.ec", "Av. Amazonas N1-23", "Venta"],
            ["RIVERJARDÍN CÍA. LTDA.", "992123456001", None, None, None, "Combustibles"],     # Excel le quitó el cero
            ["Lucila Eloina Valverde Guevara", 102030405, None, "lucila@ejemplo.ec", None, ""],   # cédula sin el cero
            ["Riverjardín Cía. Ltda.", "0992123456001", "Pedro Prueba", None, "Calle 2", ""],    # la misma empresa, otra escritura
            [None, "1700000000001", None, None, None, ""],                                    # sin nombre: no es un proveedor
            ["Servitec S.A.", "1799999999001", None, None, None, ""]]                        # otro RUC para el mismo nombre
    enc = ["Razón social", "RUC / CI", "Representante legal", "Correo electrónico", "Dirección", "Actividad económica"]
    sbp = http.server.ThreadingHTTPServer(("127.0.0.1", 0), SupabaseFalso)
    threading.Thread(target=sbp.serve_forever, daemon=True).start()
    urlp = f"http://127.0.0.1:{sbp.server_address[1]}"
    try:
        SupabaseFalso.recibido.clear(); SupabaseFalso.responde = (201, b"")
        salida, con, _ = correr(libro(proveedores=hoja, encabezado_prov=enc, ruc_2026={4: 1712345678001.0}), tmp, supa=(urlp, "sb_secret_de_prueba"))
        ok(con == base, "los contratos publicados no cambian ni un byte: el RUC nunca va al registro de las ACs")
        en_archivos = []
        for dirpath, _, archivos in os.walk(ULTIMA["trabajo"]):
            for a in archivos:
                with open(os.path.join(dirpath, a), encoding="utf-8", errors="ignore") as f:
                    t = f.read()
                    if "1792212502001" in t or "Servitec" in t:
                        en_archivos.append(a)
        ok(not os.path.exists(ULTIMA["proveedores"]) and not en_archivos,
           "no se escribe ningún archivo con los proveedores: el repositorio es público", en_archivos)
        rutas = [x[0] for x in SupabaseFalso.recibido]
        ok(rutas == ["/rest/v1/contratos?on_conflict=nro", "/rest/v1/proveedores_registro?on_conflict=id"],
           "van a la base, en su propia tabla, después de los contratos", rutas)
        cuerpo = SupabaseFalso.recibido[1][2] if len(SupabaseFalso.recibido) > 1 else [{}]
        ok(len(cuerpo) == 1 and cuerpo[0].get("id") == 1 and __import__("re").fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", cuerpo[0].get("generado") or "") is not None,
           "en una sola fila que se reemplaza entera, con la hora en que se leyó el Excel")
        prov = cuerpo[0].get("filas") or []
        por = {p["nombre"]: p for p in prov}
        ok(all(set(p) <= {"nombre", "identificacion", "representante", "email", "direccion"} for p in prov),
           "solo copia lo que usa una contraparte: nombre, cédula o RUC, representante, correo y dirección",
           sorted(set().union(*[set(p) for p in prov])) if prov else None)
        ok(por.get("Servitec S.A.") == {"nombre": "Servitec S.A.", "identificacion": "1792212502001", "representante": "Rosa Prueba",
                                         "email": "servitec@ejemplo.ec", "direccion": "Av. Amazonas N1-23"},
           "las columnas se encuentran por su rótulo («Razón social», «RUC / CI»…), y un RUC numérico sale como texto", por.get("Servitec S.A."))
        ok(por.get("RIVERJARDÍN CÍA. LTDA.", {}).get("identificacion") == "0992123456001"
           and por.get("Lucila Eloina Valverde Guevara", {}).get("identificacion") == "0102030405",
           "a un RUC de 12 dígitos y a una cédula de 9 se les repone el cero que Excel quita",
           [por.get("RIVERJARDÍN CÍA. LTDA."), por.get("Lucila Eloina Valverde Guevara")])
        ok(por.get("RIVERJARDÍN CÍA. LTDA.", {}).get("representante") == "Pedro Prueba" and "Riverjardín Cía. Ltda." not in por,
           "dos escrituras del mismo nombre son un proveedor, y una completa a la otra")
        ok(len(prov) == 4 and por.get("Repetido Uno", {}).get("identificacion") == "1712345678001",
           "la columna RUC de «2026» también cuenta, y una fila sin nombre no", [p["nombre"] for p in prov])
        ok("Supabase: 4 proveedores copiados, 4 con cédula o RUC" in salida and "dos RUC distintos" in salida,
           "el robot dice cuántos copió y avisa del proveedor con dos RUC", salida.strip().splitlines()[-3:])
        ok(not any(x in salida for x in ("1792212502001", "Servitec", "Lucila", "Rosa Prueba")),
           "y su registro, que es público, no nombra a ninguno ni muestra un RUC")

        SupabaseFalso.recibido.clear()
        salida, con, _ = correr(libro(), tmp, supa=(urlp, "sb_secret_de_prueba"))
        ok([x[0] for x in SupabaseFalso.recibido] == ["/rest/v1/contratos?on_conflict=nro"] and "no se copia nada de proveedores" in salida and con == base,
           "sin hoja ni columna RUC no se copia nada de proveedores, y el robot no se cae")
        SupabaseFalso.recibido.clear()
        wb = libro(); p = wb.create_sheet("Proveedores"); p.append(["Proveedor", "Contratos"]); p.append(["Servitec S.A.", 2])
        salida, con, _ = correr(wb, tmp, supa=(urlp, "sb_secret_de_prueba"))
        ok(len(SupabaseFalso.recibido) == 1 and "no se lee" in salida and con == base,
           "una hoja «Proveedores» sin columna de RUC o cédula no se lee, avisando")
    finally:
        sbp.shutdown()

    # Solo el Generador los lee: ninguna otra herramienta del sitio pide esa tabla (ni el archivo de antes).
    otros = []
    for dirpath, dirs, archivos in os.walk(RAIZ):
        dirs[:] = [d for d in dirs if d not in (".git", "node_modules", "instrumentos", "scripts", ".github", "supabase")]
        for a in archivos:
            if a.endswith((".html", ".js")):
                with open(os.path.join(dirpath, a), encoding="utf-8", errors="ignore") as f:
                    t = f.read()
                    if "proveedores_registro" in t or "proveedores_export" in t:
                        otros.append(os.path.relpath(os.path.join(dirpath, a), RAIZ))
    ok(not otros, "ninguna herramienta fuera de instrumentos/ lee los proveedores", otros)

    # ------------------------------------------------------------ 4
    seccion("4 · «Registro de Calificaciones»: un archivo aparte, cifrado igual")
    registro = [
        ["FIAS-FAP-2026-001", "Servitec S.A.", "Cotopaxi", "Mantenimiento", "Ana Pérez",
         datetime.datetime(2026, 10, 20), 32.5, 24, 4, 20, 80.5, "Satisfactorio", "Sí", "Todo bien"],
        # Pegada desde el CSV (separado por «;», con coma decimal): llega como texto.
        ["FIAS-FAP-2026-002", "Riverjardín", "Cotopaxi", "Combustible", "Ana Pérez",
         "2026-10-21", "30,00", "25,50", "4,00", "21,00", "80,50", "Satisfactorio", "Sí", ""],
        ["FIAS-FAP-2026-003", "x", "x", "x", "x", "2026-10-22", 1, 1, 1, 1, "abc", "", "", ""],      # sin puntaje
        ["OTRO-001", "x", "x", "x", "x", "2026-10-22", 1, 1, 1, 1, 70, "", "", ""],                   # no es un contrato
        ["FIAS-FAP-2026-004", "x", "x", "x", "x", "2026-10-22", 1, 1, 1, 1, 150, "", "", ""],         # fuera de 0 a 100
        ["FIAS-FAP-2026-005", "x", "x", "x", "x", "2026-10-23", None, None, None, None, 70, "Aceptable", "Sí", ""],
    ]
    salida, con, reg = correr(libro(registro=registro), tmp)
    ok([c for c in con] == base, "los contratos publicados no cambian por tener el registro")
    ok(reg is not None and [r["nro"] for r in reg] == ["FIAS-FAP-2026-001", "FIAS-FAP-2026-002", "FIAS-FAP-2026-005"],
       "se publican solo las filas con un contrato y un puntaje entre 0 y 100", [r["nro"] for r in reg or []])
    ok(reg[0] == {"nro": "FIAS-FAP-2026-001", "score": 80.5, "fecha": "2026-10-20",
                  "aportes": [32.5, 24.0, 4.0, 20.0], "obs": "Todo bien"},
       "una fila con números trae sus cuatro aportes, la fecha y la observación", reg[0])
    ok(reg[1] == {"nro": "FIAS-FAP-2026-002", "score": 80.5, "fecha": "2026-10-21", "aportes": [30.0, 25.5, 4.0, 21.0]},
       "una fila pegada como texto con coma decimal se lee igual", reg[1])
    ok(reg[2] == {"nro": "FIAS-FAP-2026-005", "score": 70.0, "fecha": "2026-10-23"},
       "sin aportes no se inventan: llega solo el puntaje")
    with open(os.path.join(tmp, "trabajo", "crm", "calificaciones_export.json"), encoding="utf-8") as f:
        sobre_reg = json.load(f)
    with open(os.path.join(tmp, "trabajo", "crm", "contratos_export.json"), encoding="utf-8") as f:
        sobre_con = json.load(f)
    ok(__import__("re").fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", sobre_reg.get("generado", "")) is not None,
       "el archivo del Registro lleva la hora en que el robot LEYÓ el Excel (fuera del cifrado): con ella el CLM sabe si una calificación fue retirada")
    ok(sobre_reg["generado"] <= sobre_con["generado"],
       "y esa hora no es posterior a la de los contratos, que es la del final de la corrida")
    ok("2 fila(s)" in salida and "3 fila(s) publicadas" in salida, "el robot dice cuántas descartó y cuántas publicó", salida.strip().splitlines()[-2:])

    salida, _, reg = correr(libro(registro=[]), tmp)
    ok(reg == [], "la hoja existe pero vacía: se publica una lista vacía (el Registro existe, solo que sin filas)")

    wb = libro(); r = wb.create_sheet("Registro de Calificaciones"); r.append(["Contrato", "Nota"]); r.append(["FIAS-FAP-2026-001", 80])
    salida, con, reg = correr(wb, tmp)
    ok(reg is None and "no tiene las columnas" in salida and con == base,
       "sin las columnas que el CLM exporta no se publica nada, avisando, y el robot no se cae")

    wb = libro(proveedores=[], registro=[])
    wb["Registro de Calificaciones"].title = "registro de calificaciones "
    wb["Proveedores"].title = " PROVEEDORES"
    salida, con, reg = correr(wb, tmp)
    ok(reg == [], "los nombres de las hojas se reconocen sin importar mayúsculas ni espacios de más")

    # ------------------------------------------------------------ 5
    seccion("5 · Una fecha escrita a mano se lee, y lo que no se puede leer se avisa")
    wb = libro(); h = wb["2026"]
    h["I3"] = "31/12/2026"      # fecha de fin escrita como texto (fila 3 = contrato 001)
    h["G4"] = "5-1-2026"        # fecha de inicio con guiones y sin ceros
    h["I5"] = "fin de año"      # esto no es una fecha
    h["F6"] = "doce mil"        # ni esto un monto
    salida, con, _ = correr(wb, tmp)
    ok(con is not None and con[0]["fin"] == "2026-12-31", "«31/12/2026» se publica como 2026-12-31", con and con[0]["fin"])
    ok(con is not None and con[1]["inicio"] == "2026-01-05", "«5-1-2026» se publica como 2026-01-05", con and con[1]["inicio"])
    ok("«Fecha de finalización» no se pudo leer en 1 fila(s)" in salida and "(filas 5)" in salida,
       "la fecha ilegible se avisa con su fila del Excel", salida.strip().splitlines()[:3])
    ok("«Monto (incluido IVA)» no se pudo leer en 1 fila(s)" in salida and "(filas 6)" in salida, "y el monto ilegible también")
    ok("fin de año" not in salida and "doce mil" not in salida, "el aviso no copia el contenido de la celda (el registro del robot es público)")
    salida, _, _ = correr(libro(), tmp)
    ok("no se pudo leer" not in salida, "con un Excel bien escrito no hay avisos")

    # ------------------------------------------------------------ 6
    seccion("6 · Una hoja por año: «2027» se suma sola a «2026»")
    def hoja_2027(wb, filas=2, encabezado=None, nombre="2027"):
        h = wb.create_sheet(nombre)
        h.append(["CONTROL DE CONTRATOS 2027"])
        if encabezado is not False:
            h.append(encabezado or ENCABEZADO_2026)
        else:
            h.append([])
        for i in range(1, filas + 1):
            fila = [i, f"FIAS-FAP-2027-{i:03d}", f"Servicio nuevo {i}", "Reserva Ecológica Antisana", "Combustible",
                    2000 + i, datetime.datetime(2027, 2, 1), datetime.datetime(2027, 1, 20),
                    datetime.datetime(2027, 12, 31), "Nuevo", "Servitec S.A.", 334,
                    "No", "N/A", "N/A", "N/A", 2000 + i, "Rosa Díaz", "rosa@fias.org.ec", "Activo",
                    None, None, None, 100 + i]
            if encabezado:   # mismas columnas, en el orden de ese encabezado
                fila = [fila[ENCABEZADO_2026.index(c)] for c in encabezado]
            h.append(fila)
        return h

    wb = libro(); hoja_2027(wb)
    salida, con, _ = correr(wb, tmp)
    nros = [c["nro"] for c in con or []]
    ok(len(nros) == 14, "se publican los 12 de 2026 y los 2 de 2027", len(nros))
    ok(nros[:12] == [c["nro"] for c in base] and nros[12:] == ["FIAS-FAP-2027-001", "FIAS-FAP-2027-002"],
       "primero los de 2026, en su orden de siempre, después los de 2027", nros)
    ok(all(set(c) == LLAVES_DE_SIEMPRE for c in con or []), "sin ninguna llave nueva: el año va en el número")
    ok(con is not None and con[12]["monto"] == 2001 and con[12]["inicio"] == "2027-02-01" and con[12]["carpeta"] == "101",
       "los datos de 2027 se leen con sus columnas", con and con[12])
    ok("de las hojas 2026, 2027" in salida, "el resumen del robot dice qué hojas leyó")

    al_reves = list(reversed(ENCABEZADO_2026))
    wb = libro(); hoja_2027(wb, encabezado=al_reves)
    _, con, _ = correr(wb, tmp)
    ok(con is not None and con[12]["monto"] == 2001 and con[12]["fin"] == "2027-12-31" and con[12]["correo"] == "rosa@fias.org.ec",
       "una hoja 2027 con las columnas en otro orden se lee igual", con and con[12])

    wb = libro(); wb.create_sheet("2027")
    salida, con, _ = correr(wb, tmp)
    ok(con is not None and len(con) == 12, "una hoja «2027» recién creada, vacía, no frena a la de 2026", len(con or []))
    ok("«2027» todavía no tiene encabezados ni contratos" in salida, "y se avisa que se saltó")

    wb = libro(); hoja_2027(wb, encabezado=False)
    salida, con, _ = correr(wb, tmp)
    ok(con is None and "a la hoja «2027» le faltan columnas" in salida,
       "contratos en «2027» sin encabezados: no se publica a medias, y se dice qué hoja", salida.strip().splitlines()[-1:])

    wb = libro(); h = hoja_2027(wb, filas=1); h["B3"] = "FIAS-FAP-2026-001"
    salida, con, _ = correr(wb, tmp)
    ok(con is not None and len(con) == 12 and con[0]["detalle"] == "Servicio 1",
       "un contrato copiado en las dos hojas se publica una vez, con la fila de la primera", len(con or []))
    ok("1 contrato(s) aparecen en más de una hoja de año" in salida, "y se avisa, sin decir cuál")

    wb = libro(); v = wb.create_sheet("2025"); v.append(["CONTROL 2025"]); v.append(["Ítem", "Nro. DE CONTRATO", "DETALLE DEL CONTRATO"])
    v.append([1, "FIAS-FAP-2025-001", "Contrato viejo"])
    salida, con, _ = correr(wb, tmp)
    ok(con is not None and len(con) == 12 and "2025" not in salida,
       "las hojas de antes de 2026, con otras columnas, ni se leen", salida.strip().splitlines()[-1:])

    wb = libro(); wb["2026"].title = "Contratos"
    salida, con, _ = correr(wb, tmp)
    ok(con is None and "ninguna hoja con nombre de año" in salida, "sin ninguna hoja de año no se publica nada")

    # ------------------------------------------------------------ 7
    seccion("7 · La copia a Supabase: solo con la llave, sin datos en el registro y sin frenar lo de siempre")
    sb = http.server.ThreadingHTTPServer(("127.0.0.1", 0), SupabaseFalso)
    threading.Thread(target=sb.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{sb.server_address[1]}"
    try:
        SupabaseFalso.recibido.clear(); SupabaseFalso.responde = (201, b"")
        wb = libro(); wb["2026"]["S3"] = "Ana@FIAS.org.ec "
        salida, con, _ = correr(wb, tmp, supa=(url, "sb_secret_de_prueba"))
        ok(len(SupabaseFalso.recibido) == 1, "con la llave, una sola llamada a Supabase con todos los contratos", len(SupabaseFalso.recibido))
        ruta, cab, filas = SupabaseFalso.recibido[0] if SupabaseFalso.recibido else ("", {}, [])
        ok(ruta == "/rest/v1/contratos?on_conflict=nro" and "merge-duplicates" in cab.get("Prefer", ""),
           "actualiza por número de contrato (no duplica)", ruta)
        ok(cab.get("apikey") == "sb_secret_de_prueba" and "Authorization" not in cab, "la llave va en «apikey»")
        ok(len(filas) == 12 and filas[0]["correo"] == "ana@fias.org.ec", "los 12, con el correo en minúsculas y sin espacios",
           filas[0]["correo"] if filas else None)
        COLUMNAS = {"nro", "detalle", "area", "cat", "monto", "monto_total", "inicio", "firma", "fin", "tipo", "proveedor", "ac",
                    "correo", "carpeta", "codigo_proceso", "link", "estado", "plazo", "adenda", "tipo_adenda", "modificacion",
                    "firma_adenda", "fcierre", "liquidado", "saldo"}
        ok(all(set(f) == COLUMNAS for f in filas), "solo columnas de la tabla «contratos» (no toca seguimiento ni bitácora)",
           sorted(set().union(*map(set, filas)) ^ COLUMNAS) if filas else None)
        ok(filas and filas[0]["plazo"] == "360" and filas[0]["carpeta"] == "41" and filas[0]["estado"] == "Activo",
           "el plazo y la carpeta como texto limpio («360», no «360.0»), y el estado", filas and (filas[0]["plazo"], filas[0]["carpeta"]))
        ok(con is not None and len(con) == 12, "y el archivo de siempre se publica igual")
        ok("Supabase: 12 contratos copiados" in salida and "Servicio 1" not in salida, "el registro dice cuántos, nunca cuáles")
        ok(not ULTIMA["marca_supabase"], "sin marca de falla")

        # El Registro de Calificaciones también va a la base: es lo que deja cerrar el archivo cifrado.
        SupabaseFalso.recibido.clear()
        salida, con, reg = correr(libro(registro=registro), tmp, supa=(url, "sb_secret_de_prueba"))
        rutas = [r[0] for r in SupabaseFalso.recibido]
        ok(rutas == ["/rest/v1/contratos?on_conflict=nro", "/rest/v1/registro_calificaciones?on_conflict=id"],
           "con la hoja, una segunda llamada copia el Registro de Calificaciones", rutas)
        cuerpo = SupabaseFalso.recibido[1][2] if len(SupabaseFalso.recibido) > 1 else [{}]
        ok(len(cuerpo) == 1 and cuerpo[0].get("id") == 1 and cuerpo[0].get("filas") == reg and cuerpo[0].get("generado"),
           "en una sola fila que se reemplaza entera: las mismas filas del archivo y la hora en que se leyó el Excel")
        ok("Registro de Calificaciones copiado (3 fila(s))" in salida and "Todo bien" not in salida,
           "el registro del robot dice cuántas, nunca cuáles")

        SupabaseFalso.recibido.clear()
        SupabaseFalso.responde = (400, json.dumps({"code": "23514", "message": "Failing row contains (FIAS-FAP-2026-001, Servicio 1)"}).encode())
        salida, con, _ = correr(libro(), tmp, supa=(url, "sb_secret_de_prueba"))
        ok(con is not None and len(con) == 12, "si Supabase falla, el archivo de siempre se publica igual")
        ok("no se pudo copiar a Supabase (HTTP 400, código 23514)" in salida, "y se avisa con el estado y el código", salida.strip().splitlines()[-1:])
        ok("Servicio 1" not in salida and "FIAS-FAP-2026-001" not in salida and "Failing row" not in salida,
           "sin copiar el mensaje de Supabase, que trae la fila entera")
        ok(ULTIMA["marca_supabase"], "y deja la marca para que el paso final del workflow quede en rojo")

        SupabaseFalso.recibido.clear()
        salida, con, _ = correr(libro(), tmp)
        ok(not SupabaseFalso.recibido and "Supabase" not in salida, "sin la llave, ni se intenta y nada cambia")
    finally:
        sb.shutdown()

    # ------------------------------------------------------------ 8
    seccion("8 · El link va en la fila del contrato; «Export» solo completa lo que falte")
    def con_export(wb, links):
        """La hoja Export de antes: n.º en A, link escrito a mano en O."""
        e = wb.create_sheet("Export")
        e.append(["nro"] + [None] * 13 + ["link"])
        for nro, url in links.items():
            e.append([nro] + [None] * 13 + [url])
        return wb

    wb = con_export(libro(), {"FIAS-FAP-2026-001": "https://ejemplo.sharepoint.com/uno"})
    _, con, _ = correr(wb, tmp)
    ok(con is not None and con[0]["link"] == "https://ejemplo.sharepoint.com/uno" and con[1]["link"] is None,
       "sin la columna «Link», el link sigue saliendo de «Export», como siempre", con and [c["link"] for c in con[:2]])

    wb = con_export(libro(), {"FIAS-FAP-2026-001": "https://ejemplo.sharepoint.com/viejo",
                              "FIAS-FAP-2026-002": "https://ejemplo.sharepoint.com/dos"})
    h = wb["2026"]; col = h.max_column + 1
    h.cell(2, col, "Link")
    h.cell(3, col, "https://ejemplo.sharepoint.com/nuevo")                  # FIAS-FAP-2026-001
    h.cell(5, col, "Ver contrato").hyperlink = "https://ejemplo.sharepoint.com/tres"   # 003, con otro texto
    h.cell(6, col, "pendiente")                                              # 004: no es una dirección
    salida, con, _ = correr(wb, tmp)
    links = [c["link"] for c in con or []]
    ok(links[:4] == ["https://ejemplo.sharepoint.com/nuevo", "https://ejemplo.sharepoint.com/dos",
                     "https://ejemplo.sharepoint.com/tres", None],
       "con la columna «Link» en «2026»: manda la fila, «Export» completa lo vacío, y un hipervínculo con otro texto vale",
       links[:4])
    ok(all(set(c) == LLAVES_DE_SIEMPRE for c in con or []), "sin ninguna llave nueva")
    ok("3 con link" in salida, "el resumen cuenta los links de las dos fuentes", salida.strip().splitlines()[-1:])

    wb = libro(); h = hoja_2027(wb, filas=1); col = h.max_column + 1
    h.cell(2, col, "Link del contrato"); h.cell(3, col, "https://ejemplo.sharepoint.com/2027")
    _, con, _ = correr(wb, tmp)
    ok(con is not None and con[12]["link"] == "https://ejemplo.sharepoint.com/2027",
       "un contrato de 2027 trae su link sin pasar por «Export»", con and con[12]["link"])
finally:
    shutil.rmtree(tmp, ignore_errors=True)

print("\n" + (f"✗ {fallos} de {pruebas} comprobaciones fallaron" if fallos else f"✓ {pruebas} comprobaciones, todo bien"))
sys.exit(1 if fallos else 0)
