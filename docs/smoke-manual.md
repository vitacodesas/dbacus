# Guion de smoke manual (app real)

Los E2E de Playwright usan un backend simulado; esto comprueba lo que solo se ve con la app nativa y un servidor real. Ejecutar antes de cada release, con `wails3 dev` o con el binario de `wails3 build`. Marca cada punto y anota la versión de SO y de MySQL.

Preparación: MySQL 8.x local (p. ej. `docker run --rm --tmpfs /var/lib/mysql -e MYSQL_ROOT_PASSWORD=pw -p 3306:3306 mysql:8.0`).

## Conexiones y secretos
- [ ] Crear conexión con «Guardar contraseña» activo → **Probar** muestra todos los pasos en verde.
- [ ] Cerrar y reabrir la app: la conexión sigue, conecta sin pedir contraseña (llavero del SO: en macOS aparece una entrada de «dbacus» en Acceso a Llaveros).
- [ ] Con «Guardar contraseña» desactivado, al conectar pide la contraseña y no queda nada en el llavero.
- [ ] Eliminar la conexión borra su entrada del llavero.
- [ ] Contraseña incorrecta → mensaje claro (`AUTH_FAILED`), sin la contraseña en `~/Library/Logs/…` (buscar con `grep`).
- [ ] Túnel SSH con clave y con contraseña; host key desconocida pide confianza; cambiada la bloquea.
- [ ] TLS `required` contra un servidor sin TLS falla con mensaje comprensible.

## Consultas
- [ ] `⌘/Ctrl+Enter` ejecuta la selección o, sin selección, la sentencia bajo el cursor; el botón «Ejecutar todo» corre el script entero.
- [~] `SELECT SLEEP(60)` + Detener: devuelve el control en < 1 s y el hilo desaparece de `SHOW PROCESSLIST`. (2026-10-28: Detener cancela y muestra «Consulta cancelada» con la fila `1` que MySQL devuelve a SLEEP; **no se cronometró** el tiempo de respuesta ni se miró el PROCESSLIST.)
- [ ] Resultado de 1 M de filas (`docs/benchmarks.md`): primera ventana inmediata, scroll fluido con la rueda y arrastrando la barra, sin que la ventana se congele; vigilar la memoria en el Monitor de Actividad (debe quedar acotada).
- [ ] Dos pestañas ejecutando a la vez no mezclan resultados; `SET @x=1` en una no afecta a la otra.
- [ ] BIGINT UNSIGNED máximo, DECIMAL, BLOB, JSON, DATETIME(6), NULL y emojis se ven sin pérdida.
- [ ] Cerrar la pestaña con una consulta en curso la cancela.

## Exportación (diálogos nativos)
- [x] Exportar → el **diálogo nativo de guardar** se abre, con nombre sugerido y crea carpetas. (2026-10-28, macOS)
- [x] Cancelar el diálogo no deja archivos ni toast de error. (2026-10-28)
- [ ] CSV abre bien en Excel/Numbers (acentos con BOM, comillas, saltos de línea); JSON válido (`jq . archivo.json`).
- [x] Exportar 1 M de filas muestra progreso y se puede cancelar; no queda `.partial`. (2026-10-28: 1 000 001 líneas, 6 888 893 bytes, ids únicos y completos; cancelar no deja archivo)
- [x] No sobrescribe un archivo existente sin pedirlo. (2026-10-28: macOS pregunta; cancelar conserva el original y «Replace» lo sustituye por el contenido completo)

## Modo solo lectura
- [x] Marcar «Solo lectura» con la sesión abierta: aparece el aviso con «Reconectar» y `UPDATE`/`DROP TABLE` ya se rechazan sin reconectar.
- [ ] Tras reconectar: candado en barra de estado, en la barra de la consulta y en la tarjeta. `SELECT 1` funciona; `DROP TABLE no_existe`, `SELECT 1 INTO OUTFILE '/tmp/x'` y `SET @x = 1` se rechazan.
- [ ] Quitar el modo y reconectar vuelve a permitir escribir (barra de estado: «Lectura y escritura»).

## Edición de celdas (spec 13)
Hacerlo contra una base y tabla de pruebas, no contra datos compartidos.
- [ ] `SELECT * FROM tabla` de una tabla con clave primaria: doble clic y `F2` abren el editor; `Enter` baja, `Tab` pasa a la siguiente columna, `Esc` cancela.
- [ ] Una celda editada se ve en ámbar; aparece la barra «N cambios sin aplicar». «Ver SQL» muestra los `UPDATE` con los valores.
- [ ] «Aplicar» con confirmación: tras confirmar, el valor queda en el servidor (comprobar con otro cliente) y la fila refleja lo que dejó un trigger o `ON UPDATE`.
- [ ] Conflicto: cargar el resultado, cambiar esa fila desde otro cliente, aplicar → mensaje de conflicto y **ningún** cambio del lote aplicado.
- [ ] Valores extremos: texto con emoji y comillas, cadena vacía frente a NULL (menú «Establecer NULL»), `BIGINT UNSIGNED` máximo, `DECIMAL`, `DATETIME(6)`.
- [ ] Un texto demasiado largo o un entero inválido se rechaza en la celda, sin llegar al servidor.
- [ ] JSON y textos largos o con saltos de línea: doble clic abre el diálogo ampliado; «Formatear JSON» ordena el valor; un JSON inválido dice la posición; `⌘/Ctrl+Intro` guarda.
- [ ] Columnas no editables: clave, `AUTO_INCREMENT`, generadas y binarias muestran el motivo en el tooltip de la cabecera.
- [ ] `JOIN`, alias, vistas y tablas sin clave: no se ofrece edición y el pie del grid explica por qué.
- [ ] Volver a ejecutar o cerrar la pestaña con cambios pendientes pide confirmación (`⌘/Ctrl+W` incluido: **sin probar con el atajo real**, el E2E usa el botón).
- [ ] En una conexión de «Solo lectura» no se ofrece edición.
- [ ] Ajustes → «Confirmar con el SQL a la vista»: desactivado, «Aplicar» aplica sin diálogo.
- [ ] Zona horaria: editar un `TIMESTAMP` con la sesión en una zona distinta de la del servidor (limitación conocida, spec 13).

## Insertar, duplicar y borrar filas (spec 14)
Hacerlo contra una tabla de pruebas (idealmente con un `AUTO_INCREMENT`, un índice único y una clave foránea).
- [x] «Nueva fila» (probada en la app nativa, 2026-10-28): aparece al final en verde con las celdas en «DEFAULT» y el editor abierto en la primera columna obligatoria. Rellenar, «Ver SQL» (un `INSERT` solo con las columnas rellenadas) y aplicar: la fila queda con el ID que asignó el servidor y lo que dejó un trigger o un `DEFAULT`.
- [ ] Sin las columnas obligatorias, «Aplicar» lo dice y no envía nada.
- [ ] Un `SELECT` sin una columna obligatoria de la tabla: «Nueva fila» queda deshabilitado y el pie del grid dice cuál falta.
- [ ] Clic derecho en una fila → «Insertar nueva fila a partir de esta»: copia los valores (salvo autoincremental y clave natural), se puede cambiar lo que se quiera. Con varias filas seleccionadas crea varias.
- [ ] Copiar una fila con un valor `UNIQUE` repetido: el error del servidor señala «Fila nueva N» y no se aplica nada del lote.
- [ ] `Supr` sobre una fila la marca (rojo, tachada); «Restaurar» la desmarca; al aplicar desaparece y el contador de filas baja.
- [ ] Borrar una fila cuyo valor cambió otra sesión: conflicto y **nada** del lote se aplica.
- [ ] Borrar una fila con hijos `ON DELETE CASCADE`: el diálogo avisa de las tablas afectadas; con `RESTRICT` el servidor rechaza y se revierte todo.
- [ ] Lote mixto (editar + borrar + insertar): se ve en ese orden y es atómico.

## Editar estructura de tabla (spec 19)
Hacerlo contra una tabla de pruebas con una clave foránea, un índice, una columna con `ON UPDATE CURRENT_TIMESTAMP` y otra con collation propia.
- [ ] Clic derecho en una tabla: aparece «Editar estructura» y **no se despliegan sus columnas**; en una vista no aparece.
- [ ] Cambiar el tipo de una columna: el panel muestra el `MODIFY COLUMN` en vivo; «Aplicar…» abre la revisión con el mismo SQL y el aviso de que no hay vuelta atrás.
- [ ] Tras ejecutar, `SHOW CREATE TABLE` conserva `ON UPDATE`, la collation y el comentario de las columnas tocadas.
- [ ] Borrar una columna, un índice y una clave foránea: avisos en rojo en la revisión; con una FK y su índice se ejecutan dos sentencias.
- [ ] Renombrar una columna y añadir otra `AFTER` la renombrada.
- [ ] Una tabla grande (millones de filas): aviso de tabla grande; cancelar un `ALTER` en curso lo corta en el servidor (**sin verificar contra un servidor real**).
- [ ] Alterar la tabla desde otra sesión con el editor abierto: «Aplicar» dice que la tabla cambió.
- [ ] Conexión de solo lectura: el ítem sale deshabilitado; marcar un perfil abierto como solo lectura y pulsar «Aplicar» lo rechaza.

## Consultas guardadas (spec 20)
Hacerlo con la app nativa y una carpeta de consultas nueva (borra o renombra la anterior antes de empezar).
- [ ] Al abrir el panel «Consultas» por primera vez se crea `Documentos/Dbacus/Consultas`; en macOS, comprobar si pide permiso para acceder a Documentos y qué pasa si se deniega (el panel debe mostrar el error y «Elegir otra carpeta»).
- [ ] `⌘/Ctrl+S` en una pestaña nueva: el diálogo enseña la ruta final; el archivo aparece en el explorador del SO con el SQL tal cual (abrirlo con otro editor).
- [ ] El pie del panel muestra la ruta y un clic la abre en Finder/Explorer/gestor de archivos (los tres sistemas). «Mostrar en el explorador» de un archivo lo selecciona.
- [ ] Editar el `.sql` desde otro editor con la pestaña abierta y volver a la app: sin cambios locales se recarga sola; con cambios locales sale el aviso (recargar / mantener / sobrescribir).
- [ ] Borrar el archivo desde fuera: la pestaña conserva el texto y ofrece «Guardar de nuevo».
- [ ] Cerrar y reabrir la app con una pestaña con cambios sin guardar: vuelve con el punto ● y el texto; si el archivo cambió entre medias, aparece el aviso.
- [ ] Nombres con tildes, ñ, emojis y espacios; en Windows, probar `CON`, `a:b` y un nombre con punto final (se rechazan).
- [ ] Con una conexión de solo lectura: guardar un `DROP` funciona y ejecutarlo se rechaza.
- [ ] Carpeta dentro de iCloud Drive/OneDrive/Dropbox: guardar, editar en dos equipos y mirar si aparecen copias en conflicto del sincronizador (**sin verificar**).
- [ ] Cambiar la carpeta desde Ajustes: la anterior sigue intacta y el panel muestra la nueva; «Restablecer» vuelve a la de por defecto.
- [ ] Eliminar un archivo y una carpeta: se mueven a `.papelera` dentro de la carpeta de consultas y no salen en el panel.

## Procedimientos y funciones (spec 21)
Hacerlo con la app nativa y una base de pruebas con rutinas (la verdad contra un servidor real solo se probó desde Go, no a través de los bindings de Wails).
- [ ] El árbol muestra «Procedimientos» y «Funciones» bajo la base; expandir la base **no** las carga, expandir un grupo sí (y el contador aparece).
- [ ] Base con unas 500 rutinas: expandir el grupo es instantáneo, el scroll fluye y el filtro del árbol encuentra una por nombre.
- [ ] Doble clic abre el código en Monaco (workers locales, sin pantalla en blanco) tanto en el build como en `wails3 dev`; pestaña «Parámetros» correcta.
- [ ] Editar el cuerpo: la revisión muestra `SET`, la rutina temporal, los dos `DROP` y el `CREATE`; tras ejecutar, el código nuevo está en el servidor y no queda ninguna `__dbacus_tmp_*`.
- [ ] Editar con un error de sintaxis: falla en la comprobación previa y la rutina original sigue intacta y ejecutable.
- [ ] Rutina con `DEFINER` de otro usuario (sin `SET_USER_ID`/`SUPER`): aparece el aviso y «Recrear con mi usuario» funciona (**sin verificar contra un servidor real**).
- [ ] Rutina con permisos `GRANT` concedidos a otro usuario: tras editar se pierden (el aviso lo anuncia).
- [ ] Cancelar un `Apply` justo entre el `DROP` y el `CREATE`: la original se restaura (**sin verificar contra un servidor real**).
- [ ] Un usuario sin privilegio para ver el cuerpo: «No tienes privilegio…», sin editor (**sin verificar**).
- [ ] Crear (plantilla de Go), borrar (la revisión enseña el código y permite copiarlo) y «Copiar CALL».
- [ ] Conexión de solo lectura: se ve el código; Editar, Nuevo… y Eliminar salen deshabilitados; marcar el perfil como solo lectura con la sesión abierta bloquea el siguiente `Apply`.
- [ ] Un `CREATE PROCEDURE` ejecutado desde una pestaña de consulta refresca el grupo de rutinas sin recargar las tablas.
- [ ] «Ver CREATE» de una tabla se ve en Monaco de solo lectura y se puede copiar.

## Monitoreo DBA (spec 22)
Hacerlo con la app nativa contra un servidor real (la verdad contra el servidor solo se probó desde Go y la UI contra el simulado; nada pasó por los bindings de Wails con un servidor real).
- [ ] El ítem «Monitor» de la barra de actividad abre la vista; volver a las consultas conserva las pestañas, el texto de Monaco, los resultados y las ediciones pendientes (Monaco sin perder tamaño ni foco).
- [ ] **En vivo sin iniciar**: al abrir la pestaña la tabla se mueve sin pulsar «Iniciar», la franja dice «no se guarda» y la ejecución no existe en «Ejecuciones»; «Pausar» la congela y deja de llegar `monitor:processes`; con «Iniciar la vista en vivo al abrir la pestaña» desactivado en Ajustes la pestaña abre en pausa y «Reanudar» la arranca; el intervalo de Ajustes se aplica (como mucho 15 s después, en la siguiente renovación).
- [ ] **Volver a las consultas** (T16.9): con consultas abiertas y el Monitor delante, abrir una consulta guardada, una entrada del historial o pulsar `⌘/Ctrl+T` te devuelve a las consultas con esa pestaña visible; la franja «← Consultas (N)» del Monitor lista las pestañas (con el punto de «sin guardar») y un chip te lleva a ella.
- [ ] **Quién en Top queries** (T16.10, ⚑D17): con una app real (o dos usuarios) ejecutando carga contra MySQL 8.0+, la columna «Quién» del ranking muestra usuario y host sin puerto y «+N» si hay más; el detalle los lista con las muestras; una consulta más rápida que el intervalo puede salir sin «quién» (es esperado y el texto lo avisa); en MariaDB la columna sale «—» y dice que falta `STATEMENT_DIGEST`. Revisar con el volumen real de actores en `app.db`.
- [ ] **Terminar proceso**: desde una segunda sesión lanza `SELECT SLEEP(120)`; en «En vivo» pulsa el botón de apagar de esa fila: el diálogo trae «Cancelar la consulta» marcado; confírmalo y la segunda sesión recibe «Query execution was interrupted» y sigue conectada. Repite con «Cerrar la conexión»: la fila desaparece y esa sesión pierde la conexión. Con un usuario sin `CONNECTION_ADMIN`/`SUPER` sobre ese hilo aparece el aviso de privilegio. En un perfil de solo lectura el botón no existe y el detalle solo ofrece copiar. Si matas la conexión de una pestaña de esta misma app, esa pestaña deja de funcionar (el diálogo lo avisa).
- [ ] **En vivo**: la lista de procesos coincide con `SHOW PROCESSLIST` hecho a mano; la conexión del propio monitor no aparece; «Copiar KILL» y «KILL QUERY» pegan el texto correcto; el máximo de conexiones coincide con `@@max_connections`.
- [ ] **Servidor con carga** (p. ej. `sysbench` o un bucle de consultas con una sin índice): iniciar el monitoreo; tras unos minutos «Top queries» muestra la consulta cara arriba por tiempo total, con filas examinadas/enviadas altas y «sin índice»; cambiar de criterio reordena.
- [ ] **Ejecución de varias horas**: dejar monitoreando 4–8 h con el intervalo por defecto (30 s). Comprobar que la app no crece en memoria de forma sostenida, que el tamaño de `app.db` está en el orden de lo medido (~5 MiB/día en datos sintéticos) y que la carga del servidor por el monitor es despreciable (`SHOW PROCESSLIST` y `Threads_connected`: el monitor es una sola conexión).
- [ ] **Cierre y reapertura de la app** con el monitoreo en marcha: al reabrir, «Ejecuciones» muestra la anterior con motivo «App cerrada» (o «Cierre brusco» si se mató el proceso) y las gráficas muestran el tramo como hueco «sin datos», no como ceros ni línea continua.
- [ ] **Cerrar la conexión** con el monitoreo en marcha: la ejecución termina con «Conexión cerrada» y aparece el aviso; reconectar y reiniciar no mezcla las lecturas (la primera muestra solo fija la línea base).
- [ ] **Reinicio o `TRUNCATE`** (en un servidor de pruebas): `TRUNCATE TABLE performance_schema.events_statements_summary_by_digest` y reinicio del servidor durante la ejecución no producen picos negativos ni enormes en el ranking ni en las tasas.
- [ ] **Usuario sin `PROCESS`**: banner «solo se ven los procesos de tu propio usuario» con el `GRANT` copiable; el monitoreo funciona con lo que se ve.
- [ ] **Usuario sin `SELECT` en `performance_schema`**: «Top queries» muestra el motivo y el `GRANT`; En vivo y Métricas siguen funcionando; no se ejecutó nada para arreglarlo.
- [ ] **`performance_schema` apagado** (`performance_schema=OFF` y reinicio): el aviso dice que requiere reiniciar el servidor y no ofrece ningún botón para activarlo.
- [ ] **MariaDB 10.11 con `performance_schema=ON`** (la imagen de prueba lo trae apagado): el ranking de extremo a extremo, los digests propios del monitor ocultos y las columnas del digest (**sin verificar**).
- [ ] **Mutex del processlist bajo carga** en MySQL 8.0.22+ con cientos de conexiones activas: medir la latencia de otros clientes con y sin la vista En vivo abierta (intervalo de 2 s) y con `performance_schema_show_processlist` en ON y OFF (**sin medir**).
- [ ] **Perfil de solo lectura**: se puede iniciar el monitoreo y no se escribe nada en el servidor (comprobar con el general log o `performance_schema` que solo hay `SELECT`/`SHOW`/`SET SESSION`).
- [ ] **Anotaciones**: clic en una gráfica o «Añadir nota» crea la línea vertical; borrarla la quita; sobrevive al reiniciar la app.
- [ ] **Gráficas (uPlot)** en la ventana nativa de macOS, Windows y Linux, en claro y oscuro: se pintan, no hay pantalla en blanco ni violaciones de CSP, cambiar de tema las repinta, y funcionan tanto en el build como en `wails3 dev`.
- [ ] **Ajustes**: cambiar retención, tope de tamaño e intervalo y reabrir; un valor fuera de rango se rechaza en el campo. «Borrar datos» pide confirmación y vacía «Ejecuciones».
- [ ] Rango de 7 días en «Top queries» con varios días de datos crudos: tarda del orden de 0,7 s (spinner visible) y no bloquea la interfaz.

## Migrar schema (spec 23)
Hacerlo con la app nativa contra un servidor real (la ruta por Go y la de dentro del servidor solo se probaron contra contenedores y el backend simulado).
- [ ] Clic derecho en una base → «Migrar schema…»: el asistente abre con el destino en la misma conexión y un nombre propuesto; un nombre de sistema, el mismo schema o uno vacío no avanzan y el motivo sale en rojo.
- [ ] Paso «Contenido»: marca «Solo estructura» en una tabla con filas y migra: en el destino la tabla existe con sus columnas, índices y claves, sin filas, y su primer `AUTO_INCREMENT` es 1; el resto trae todas sus filas.
- [ ] Tras migrar un schema con rutinas, vistas y triggers, pulsa «Verificar»: dice cuántos objetos comparó y, sin diferencias, «mismo código en rutinas, vistas y triggers». Cambia una rutina directamente en el destino y vuelve a verificar: sale «Procedimiento x: código distinto».
- [ ] Con un usuario que solo tiene `ALL` sobre el schema origen (sin `SHOW_ROUTINE` global): en el paso «Contenido» las rutinas salen en una línea ámbar «no se puede leer su código…», no se pueden marcar, y si desmarcas todo lo demás el aviso dice por qué no hay nada que migrar. Con `GRANT SHOW_ROUTINE ON *.*` (y una conexión nueva) pasan a poder elegirse.
- [ ] Migra dos veces al mismo destino con «omitir lo que ya existe»: la segunda vez cada rutina, vista y trigger sale «ya existe con el mismo código, se omite» y ninguno se vuelve a crear; cambia una rutina en el destino y comprueba que sale «código distinto» y que NO se reemplaza.
- [ ] **Servidor con un schema de varios GB** (tablas con y sin clave primaria, foráneas cíclicas): el plan enseña ruta, workers, trozos, avisos y el SQL; «Migrar» copia con la barra avanzando, filas/s y tiempo restante razonables; al terminar las tablas, foráneas, vistas, rutinas y triggers del destino existen y apuntan al destino.
- [ ] **El origen no se toca**: mientras corre, el servidor de origen no registra ninguna escritura de la migración (general log o `performance_schema`); con un usuario de solo `SELECT` sobre el origen la migración termina igual.
- [ ] **Cancelar** una copia larga dentro del servidor: pasa a «Cancelando…», el `INSERT … SELECT` desaparece de `SHOW PROCESSLIST` (el `KILL QUERY` surte efecto) y queda «Cancelada»; «Limpiar destino» pide escribir el nombre y borra solo lo creado.
- [ ] **Cerrar el asistente con la copia en marcha**: sigue en segundo plano, avisa al terminar y al reabrir vuelve al progreso o al resultado.
- [ ] Un destino de solo lectura se rechaza; el origen de solo lectura es válido. Un destino con `sql_require_primary_key` y tablas sin PK se rechaza antes de crear nada.
- [ ] Destino en **otro servidor** (MySQL → MySQL): los datos coinciden; MySQL 8 → MariaDB se rechaza por el collation.
- [ ] Vistas/rutinas con **DEFINER** de otro usuario y con SQL dinámico (`PREPARE`): salen los avisos del plan y el resultado es el esperado.
- [ ] Servidor con `lower_case_table_names` distinto de 0: migrar a un nombre que solo difiere en mayúsculas se rechaza como el mismo schema.
- [ ] «Verificar» con las foráneas apagadas durante la carga: con el origen quieto no encuentra huérfanos; con filas huérfanas conocidas las encuentra.

## Ajustes e interfaz
- [ ] Cambiar tema/idioma en Ajustes (`⌘/Ctrl+,`) y reabrir: se conserva. Ancho del panel y del divisor también.
- [ ] Un límite de filas bajo (p. ej. 1 000) aplica a la siguiente consulta; uno fuera de rango se rechaza en el campo.
- [ ] Barra de título: se puede arrastrar la ventana y los botones nativos no se tapan (macOS).
- [ ] Atajos en macOS (⌘) y en Windows/Linux (Ctrl).
- [ ] Historial: aparece lo ejecutado, «No guardar historial» en la conexión lo desactiva, búsqueda y borrado funcionan.

## Registro
- 2026-10-28 (tarde, macOS): verificado el modo solo lectura con la sesión abierta (protección al instante, aviso «Reconectar», candado visible), el llavero (la entrada se crea al guardar y desaparece al borrar la conexión) y la corrección C1 (base por pestaña tras reconectar).
- 2026-10-28 (macOS, `wails3 dev`, MySQL de prueba): verificado el bloque de exportación completo y la cancelación de SLEEP. Hallazgo: la exportación con LIMIT automático exportaba solo lo cargado; corregido (spec 07). Pendiente: llavero, SSH/TLS, solo lectura en la app nativa, CSP en la ventana nativa, fluidez del scroll con 1 M de filas.
- 2026-10-28 (noche, macOS): verificado «Nueva fila» y la reapertura de la conexión de la pestaña tras detener una consulta (C7). Pendiente de probar en la app nativa: insertar a partir de una fila existente, eliminar/restaurar, conflictos de borrado, CASCADE/RESTRICT y el lote mixto.
- 2026-11-04: añadido el bloque «Monitoreo DBA» (spec 22). Nada verificado aún en la app nativa.
- 2026-11-12: añadidos los puntos «Volver a las consultas» (T16.9) y «Quién en Top queries» (T16.10). Nada verificado aún en la app nativa.
- 2026-11-14: añadido el bloque «Migrar schema» (spec 23). Nada verificado aún en la app nativa.
