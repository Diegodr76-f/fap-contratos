# Formatos: lo que cada variable imprime de verdad

El nombre de la variable no basta. Dos herramientas pueden rellenar `{montoTotalLetras}` y
producir textos distintos, y el documento se firma igual.

**La fuente del formato es el campo `ejemplo` de cada variable en el catálogo.** Si está lleno,
manda. Si está vacío, mira aquí.

---

## Montos en letras — un solo criterio

**`{…Letras}` son solo las palabras**, en todas las herramientas (La Mágica, CLM, Calificador y
Generador de Instrumentos). La cifra la pone la plantilla:

```
USD {montoTotal} ({montoTotalLetras}) incluidos impuestos
→ USD 3.200,00 (Tres mil doscientos con 00/100 dólares de los Estados Unidos de América) incluidos impuestos
```

«incluidos impuestos», si va, se escribe en la plantilla. Nunca escribas a mano «con NN/100
dólares…»: eso sí viene dentro. La función es `letrasDolares()`, copiada letra por letra en las
cuatro herramientas; `probar_generador.js` (sección 39) comprueba que no se separen y que en las
plantillas cada `{xLetras}` vaya como `USD {x} ({xLetras})`.

---

## Dinero en cifra

Punto de miles y coma decimal, siempre dos decimales (`es-EC`): `9.120,45`, `850,00`.

El prefijo `USD` lo pone la plantilla, nunca la variable.

## Fechas

Las variables de tipo `fecha` se imprimen **largas y en español**: `4 de septiembre de 2026`.
Nunca `2026-09-04` ni `04/09/2026`, que es el formato de pantalla.

La hora, cuando hace falta, va **dentro** de la fecha: el ejemplo de `fechaLimite` es
`15 de julio de 2026, 16h00`. Las excepciones son `horaSesion` y `horaCierre`, que son dos horas
distintas del mismo acto y no caben en una sola fecha.

## Cantidades en letras que no son dinero

Hay variables `letras` que no son montos —un plazo, por ejemplo—. Ahí no se escribe «dólares»
ni «/100»: son la cantidad en palabras y nada más.

`{plazoenletras}` sale de `{plazo}` (`origen` en el catálogo), en minúscula y con «un» delante de
«días»: `quince`, `un`, `veintiún`. Va solo, con la cifra y la concordancia escritas aparte:
`{plazoenletras} ({plazo}) {diaDias}` → «quince (15) días», «un (1) día». Lo calculan
`plazoEnLetras()` en La Mágica y `formatoLetras()` en el Generador de Instrumentos.
