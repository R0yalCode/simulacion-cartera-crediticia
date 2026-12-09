# Revisiones de tareas: procedimiento (ronda 3, ciclos B y C)

Este directorio guarda las **fichas de revisión** de las tareas de la ronda 3 (opción A del plan de continuación, aprobada por R0yalCode el 2026-12-09). Las fichas son la evidencia versionada de quién revisó, probó o decidió qué en cada tarea.

## Principios

- Las tareas se implementan de forma centralizada desde el equipo de R0yalCode, que es autor y committer de los commits (política local v3.1).
- **Ser responsable asignado de una tarea no equivale a haberla implementado ni revisado.**
- Una ficha solo registra hechos reales: observaciones, pruebas ejecutadas con su salida, correcciones y decisiones técnicas. Si el responsable no revisa, la ficha lo dice («sin revisión del responsable») y no se inventa ninguna contribución.
- **No se incluyen correos personales.** Los integrantes se identifican por su usuario de GitHub, si han dado su consentimiento para mostrar su identidad; si no, como «integrante del equipo».
- El historial no se reescribe: una ficha completada después del commit de la tarea se versiona en un commit nuevo y no añade coautoría al commit anterior.

## Flujo por tarea

1. **Implementación y pruebas.** Claude implementa la tarea en su rama y ejecuta todas las pruebas.
2. **Ficha inicial.** Se crea `R3/<TAREA>.md` a partir de `PLANTILLA_REVISION.md`, con el estado «Pendiente de revisión del responsable».
3. **Paquete de revisión.** R0yalCode envía al responsable:
   - el diff: `git diff develop...<rama> -- <archivos>` o `git format-patch develop..<rama>`;
   - la salida de las pruebas;
   - capturas, si la tarea es visual;
   - los criterios de aceptación.
4. **Revisión.** El responsable devuelve la ficha rellenada.
5. **Correcciones.** Las observaciones aceptadas se corrigen antes de integrar; la ficha indica cómo se resolvió cada una.
6. **Registro.** La bitácora local registra el tipo de contribución, la fecha, el medio y el enlace a la ficha.
7. **Coautoría.** `Co-authored-by` solo si la ficha muestra una **contribución sustancial** y consta la **autorización de privacidad** para figurar como coautor (correo registrado o dirección `noreply` verificada). Si no, el commit va sin trailer y la bitácora registra el motivo.

## Contribución sustancial (al menos una)

- Una observación técnica aceptada que cambió el código.
- La validación de los criterios de aceptación ejecutando las pruebas en su propio equipo, con la salida adjunta.
- Una decisión de diseño documentada y aplicada.
- Una corrección propuesta y aplicada.

Una conformidad sin revisión, como un simple «ok», **no** es contribución sustancial.

## Estados de una ficha

| Estado | Significado |
|---|---|
| Pendiente de revisión del responsable | Implementada y probada; paquete de revisión preparado o enviado |
| Revisada con observaciones | El responsable devolvió observaciones; pendientes de resolver |
| Revisada y conforme | Revisión completa y observaciones resueltas |
| Sin revisión del responsable | El responsable no participó o no respondió; se integra sin coautoría |

## Revisiones por pull request en GitHub (preparado, NO activo)

Se activará solo cuando R0yalCode autorice publicar las ramas de funcionalidad:

1. R0yalCode publica la rama de la tarea (`git push origin <rama>`) y abre un pull request hacia `develop`, enlazando la ficha.
2. El responsable revisa con **su propia cuenta de GitHub**: comentarios en línea y aprobación o petición de cambios. GitHub conserva el registro de quién aprobó.
3. Las correcciones se añaden como commits nuevos en la rama (sin force-push).
4. La ficha versionada enlaza el pull request y resume la revisión; la bitácora registra el enlace.
5. El merge a `develop` lo hace R0yalCode, con `--no-ff` y su autorización, igual que hasta ahora.

Una aprobación de pull request sin comentarios ni pruebas tampoco es, por sí sola, contribución sustancial.
