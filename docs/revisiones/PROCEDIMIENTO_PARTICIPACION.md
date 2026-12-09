# Procedimiento de participación técnica y coautoría (ronda 3, ciclos B y C)

**Objetivo:** que cada integrante figure como coautor en Git de los commits **en los que participa de verdad**, con evidencia comprobable. La asignación de una tarea no basta.

Este procedimiento aplica la política local v3.1 sin cambiarla: los commits los crea R0yalCode (autor y committer); un integrante figura como `Co-authored-by` solo si hay **contribución sustancial demostrada** y **consentimiento** para figurar como coautor. No se reescribe el historial.

---

## 1. Roles

| Integrante | Tareas pendientes | Además revisa |
|---|---|---|
| Dan-San837 | B7, B8, B9 · C1, C2, C3 | Interfaz y accesibilidad de las tareas visuales de otros |
| BrTrl3 | B6 · C4, C6, C13 | Rendimiento y coherencia del motor (B1, B2, B3 y B5 ya integradas: sus aportaciones irían en commits nuevos) |
| 7777-C | B10, B11, B12 · C7, C8, C15 | Validación visual de las gráficas (posición de VaR y ES, colores, legibilidad) |
| Anthony-YP | B13, B14 · C10, C11, C12, C16 | Modelos, fórmulas y documentación (B15 ya integrada) |
| R0yalCode | Backend (B2, B3), coordinación, integración | Envío de paquetes, registro de consentimientos, merges |

---

## 2. Ciclo de una tarea asignada a otro integrante

```
[1] Commit de PROPUESTA  →  [2] Paquete técnico  →  [3] Participación del integrante
        (sin trailer)          (R0yalCode lo envía)     (revisa, prueba, corrige, decide)
                                                                   │
[6] Merge a develop  ←  [5] Comprobación  ←  [4] Commit de CIERRE (aportaciones + ficha + evidencias)
    (autorizado)          de coautoría          (con Co-authored-by solo si procede)
```

1. **Commit de propuesta.** Claude implementa la tarea en su rama y ejecuta todas las pruebas. Mensaje: `tipo(área): … (propuesta para revisión)`. Lleva la ficha en estado «Pendiente de revisión del responsable». **Sin trailer.**
2. **Paquete técnico.** Se genera del commit de propuesta: el parche (`git format-patch`), el diff con estadísticas, la salida de las pruebas, los criterios de aceptación, la ficha y, si es visual, capturas. R0yalCode lo envía al integrante. Claude no envía mensajes.
3. **Participación del integrante.** Dentro del plazo que haya indicado, el integrante:
   - aplica el parche en su copia (`git am` sobre el hash indicado) y **ejecuta las pruebas en su equipo**;
   - revisa el código y los criterios;
   - devuelve la **ficha rellenada** y sus **evidencias** (§3): observaciones, correcciones propuestas (texto o parche), decisiones técnicas y la salida de sus pruebas.
4. **Commit de cierre.** Claude incorpora las aportaciones aceptadas (correcciones, pruebas nuevas, decisiones) y añade a la ficha y a `docs/revisiones/R3/evidencias/` las evidencias. Mensaje: `tipo(área): … (cierre tras revisión de <usuario>)`, con un párrafo que dice qué aportó el integrante.
5. **Comprobación de coautoría** (§4), antes de crear el commit de cierre. Solo si se cumple se añade `Co-authored-by`.
6. **Merge a develop**, con la autorización expresa de R0yalCode, cuando la tarea está cerrada.

Si el integrante **no participa** en el plazo, el commit de cierre solo actualiza la ficha a «Sin revisión del responsable» y va **sin trailer**. No se inventa nada.

Si participan **varias personas** (por ejemplo, una revisión cruzada de 7777-C en una tarea de Dan-San837), cada una figura **solo** si su propia contribución está demostrada y consta su consentimiento.

---

## 3. Evidencias que cuentan

| Tipo de contribución | Evidencia obligatoria | Dónde queda |
|---|---|---|
| Corrección de código | Su propuesta (texto, fragmento o parche) y el commit que la aplica | Ficha §3 + `evidencias/<TAREA>-<usuario>-correccion.*` + diff del commit de cierre |
| Pruebas ejecutadas en su equipo | Salida completa de las pruebas, con el hash probado y las versiones de Python y Node | `evidencias/<TAREA>-<usuario>-pruebas.txt` |
| Prueba nueva propuesta | El caso propuesto y la prueba incorporada | Ficha §3 + archivo de pruebas |
| Decisión técnica | Qué se decidió, por qué y dónde se aplicó | Ficha §3 «Decisiones técnicas» |
| Observación aceptada | Texto de la observación y cómo se resolvió (commit) | Ficha §3 «Observaciones» |
| Validación visual (gráficas o interfaz) | Capturas suyas o comentarios sobre capturas concretas, con el resultado | `evidencias/<TAREA>-<usuario>-visual.*` + ficha |

**No cuenta como contribución sustancial:**
- una conformidad sin revisión, como un simple «ok»;
- la asignación de la tarea;
- una revisión sin observaciones ni pruebas ejecutadas.

La salida de pruebas debe incluir el hash del commit probado (`git rev-parse HEAD`), para poder comprobar que corresponde a la propuesta.

Las evidencias **no incluyen correos**: solo el usuario de GitHub. Antes de versionarlas se comprueba que no contienen datos personales.

---

## 4. Comprobación de coautoría (antes del commit de cierre)

Se añade `Co-authored-by: <Usuario> <dirección>` **solo si se cumplen las tres condiciones**:

1. **Contribución demostrada**: la ficha tiene al menos una contribución del §3 con su evidencia.
2. **Consentimiento de coautoría** registrado en la bitácora local, con la dirección elegida (correo registrado o `noreply` verificada) y la fecha.
3. La contribución corresponde **a este commit**: lo que el integrante aportó está en el diff o en las evidencias de este commit.

Si falta cualquiera, el commit va sin trailer y la bitácora indica qué faltó. El consentimiento para **mostrar la identidad** (usuario de GitHub en las fichas) se registra por separado del consentimiento para **figurar como coautor**.

---

## 5. Tareas ya integradas (B5, B15 y el ciclo A)

Sus commits no se modifican. Si un integrante revisa ahora una tarea ya integrada y aporta una corrección, una prueba o una validación, esa aportación va en un **commit nuevo** con su `Co-authored-by` (si hay consentimiento). Así aparece como coautor de lo que aporta, sin reescribir el historial.

---

## 6. Revisiones por pull request (cuando se autorice el push)

Con push autorizado, el paso 3 puede hacerse como revisión de pull request en GitHub con la cuenta del integrante: comentarios en línea, sugerencias y aprobación. GitHub guarda el registro, que se enlaza desde la ficha. Las correcciones se incorporan en el commit de cierre, sin force-push, y el merge lo sigue haciendo R0yalCode.

---

## 7. Lo que este procedimiento no hace

- No añade coautores por asignación ni de forma automática.
- No marca ninguna tarea como revisada sin la ficha y las evidencias.
- No modifica commits existentes.
- No cambia el autor de los commits centralizados (R0yalCode).

Un integrante que quiera **implementar él mismo** una tarea y commitear con su propia identidad desde su equipo usaría una modalidad distinta de la centralizada. Requeriría una decisión expresa de R0yalCode y este procedimiento no la introduce.
