# Fuente única de las traducciones: cada hoja es P(español, inglés). Genera src/i18n/es.json y en.json.
# Uso: python scripts/i18n.py   (desde la carpeta web)
import io
import json
import os


def P(es, en):
    return (es, en)


def L(*v):
    return {str(i + 1): P(*x.split('|')) for i, x in enumerate(v)}


nav = {
    'main': P('Navegación principal', 'Main navigation'), 'overview': P('Resumen ejecutivo', 'Executive summary'), 'reports': P('Reportes', 'Reports'),
    'explorer': P('Explorador', 'Explorer'), 'followups': P('Seguimientos', 'Follow-ups'), 'recs': P('Recomendaciones', 'Recommendations'),
    'drivers': P('Drivers', 'Drivers'), 'etl': P('ETL y calidad', 'ETL and quality'), 'config': P('Reglas y umbrales', 'Rules and thresholds'),
    'sql': P('Laboratorio SQL', 'SQL lab'), 'evidence': P('Evidencia', 'Evidence'), 'myResults': P('Mis resultados', 'My results'),
    'survey': P('Encuesta', 'Survey'), 'logs': P('Registro', 'Log'), 'myRecs': P('Mis recomendaciones', 'My recommendations'),
    'myFollow': P('Mi seguimiento', 'My follow-up'), 'settings': P('Ajustes', 'Settings'), 'more': P('Más', 'More'),
    'collapse': P('Contraer', 'Collapse'), 'expand': P('Expandir', 'Expand'),
}
navShort = {k: v for k, v in nav.items() if k not in ('main', 'more', 'collapse', 'expand')}
navShort.update({'overview': P('Resumen', 'Summary'), 'myResults': P('Resultados', 'Results'), 'myRecs': P('Consejos', 'Tips'),
                 'followups': P('Seguim.', 'Follow-up'), 'recs': P('Recom.', 'Recs'), 'myFollow': P('Seguim.', 'Follow-up')})

IDS = ['KPI-%02d' % i for i in range(1, 10)]
NAMES = ['Satisfacción con la vida|Life satisfaction', 'Balance afectivo|Affect balance', 'Florecimiento|Flourishing',
         'Índice de bienestar suficiente|Sufficient wellbeing index', 'Índice de cambio neto|Net change index',
         'Horas semanales de interacción significativa|Weekly meaningful interaction hours',
         'Días semanales de actividad física|Weekly physical activity days', 'Índice de alerta|Alert index', 'Calidad de las interacciones|Quality of interactions']
UNITS = ['de 5 a 35|from 5 to 35', 'de −24 a +24|from −24 to +24', 'de 8 a 56|from 8 to 56', 'índice 0 a 1|index 0 to 1', 'índice −1 a +1|index −1 to +1', 'horas por semana|hours per week',
         'días por semana|days per week', 'índice 0 a 1|index 0 to 1', 'valoración de 1 a 5|rating from 1 to 5']

T = {
    'app': {'name': P('Bienestar', 'Wellbeing')},
    'nav': nav,
    'navShort': navShort,
    'common': {
        'wave': P('Medición', 'Wave'), 'week': P('Semana', 'Week'), 'term': P('Periodo', 'Term'), 'student': P('Estudiante', 'Student'),
        'loading': P('Cargando', 'Loading'), 'retry': P('Reintentar', 'Retry'), 'close': P('Cerrar', 'Close'), 'cancel': P('Cancelar', 'Cancel'),
        'save': P('Guardar', 'Save'), 'apply': P('Aplicar', 'Apply'), 'copy': P('Copiar', 'Copy'), 'copied': P('Copiado', 'Copied'),
        'remove': P('Quitar', 'Remove'), 'skip': P('Saltar al contenido', 'Skip to content'), 'noData': P('Sin datos para esta selección', 'No data for this selection'),
        'back': P('Atrás', 'Back'), 'next': P('Siguiente', 'Next'), 'more': P('Ver más', 'Show more'),
    },
    'kpi': {
        'name': {i: P(*v.split('|')) for i, v in zip(IDS, NAMES)},
        'unit': {i: P(*v.split('|')) for i, v in zip(IDS, UNITS)},
        'goal': P('bueno', 'good'), 'noPrev': P('Sin medición anterior', 'No previous wave'),
        'vsWaves': P('(medición {{last}} frente a {{prev}})', '(wave {{last}} vs {{prev}})'), 'better': P('mejora', 'better'), 'worse': P('empeora', 'worse'),
        'sparkLabel': P('Tendencia de {{id}}', '{{id}} trend'),
        'note10': P('El índice de aplicación mide el uso que declara el estudiante, no el efecto en su bienestar.', 'The uptake index measures self-reported use, not the effect on wellbeing.'),
    },
    'dim': {
        'Facultad': P('Facultad', 'Faculty'), 'Escuela': P('Escuela', 'School'), 'RangoEdad': P('Rango de edad', 'Age range'), 'Sexo': P('Sexo', 'Sex'),
        'CicloEstudios': P('Ciclo de estudios', 'Study cycle'), 'RangoIngreso': P('Rango de ingreso', 'Income range'),
        'PeriodoAcademico': P('Periodo académico', 'Academic term'), 'Mes': P('Mes', 'Month'), 'Semana': P('Semana', 'Week'), 'Fecha': P('Fecha', 'Date'),
        'OlaMedicion': P('Medición (ola)', 'Wave'), 'TipoVinculo': P('Tipo de vínculo', 'Tie type'), 'Modalidad': P('Modalidad', 'Mode'),
        'TipoInteraccion': P('Tipo de interacción', 'Interaction type'), 'TipoActividad': P('Tipo de actividad', 'Activity type'),
        'Intensidad': P('Intensidad', 'Intensity'), 'Actividad': P('Actividad', 'Activity'), 'CategoriaBienestar': P('Categoría de bienestar', 'Wellbeing category'),
        'DominiosSuficientes': P('Dominios suficientes', 'Sufficient domains'), 'Dominio': P('Dominio (satisfacción, afecto, florecimiento)', 'Domain (satisfaction, affect, flourishing)'),
        'CategoriaCambio': P('Cambio respecto de la medición anterior', 'Change vs previous wave'), 'UsoRecomendaciones': P('Uso de recomendaciones', 'Use of recommendations'), 'EstadoSeguimiento': P('Estado del seguimiento', 'Follow-up status'),
        'MotivoAlerta': P('Motivo de alerta', 'Alert reason'), 'Categoria': P('Categoría de recomendación', 'Recommendation category'),
        'Origen': P('Origen', 'Source'), 'EstadoRecomendacion': P('Estado de la recomendación', 'Recommendation status'),
    },
    'error': {'offline': P('No se pudo conectar con la API. Revisa que el servidor esté en marcha.', 'Could not reach the API. Check the server is running.')},
    'estado': {'bueno': P('Bueno', 'Good'), 'regular': P('Regular', 'Fair'), 'malo': P('Malo', 'Poor')},
    'filters': {
        'title': P('Filtros', 'Filters'), 'term': P('Periodo', 'Term'), 'termAll': P('Periodo actual', 'Current term'), 'wave': P('Medición', 'Wave'),
        'faculty': P('Facultad', 'Faculty'), 'school': P('Escuela', 'School'), 'reset': P('Limpiar filtros', 'Clear filters'),
        'kHint': P('Los grupos con menos de {{k}} estudiantes se ocultan', 'Groups under {{k}} students are hidden'),
    },
    'privacy': {'suppressed': P('Grupo con menos de 5 estudiantes: valor oculto por privacidad', 'Group under 5 students: value hidden for privacy')},
    'palette': {
        'title': P('Paleta de comandos', 'Command palette'), 'search': P('Buscar', 'Search'), 'placeholder': P('Escribe una página o acción…', 'Type a page or action…'),
        'empty': P('Sin resultados', 'No results'), 'go': P('Ir a', 'Go to'), 'actions': P('Acciones', 'Actions'),
        'theme': P('Cambiar tema claro u oscuro', 'Toggle light or dark theme'), 'lang': P('Switch to English', 'Cambiar a español'),
    },
    'auth': {'logout': P('Cerrar sesión', 'Sign out'), 'menu': P('Menú de {{name}}', '{{name}} menu')},
    'login': {
        'title': P('Ingresar', 'Sign in'), 'subtitle': P('Evalúa y mejora tu bienestar subjetivo universitario', 'Assess and improve your university subjective wellbeing'),
        'roleLabel': P('Perfil', 'Profile'), 'email': P('Correo institucional', 'Institutional email'), 'submit': P('Ingresar', 'Sign in'),
        'demo': P('Ingreso de demostración sin contraseña, con datos sintéticos. No usar así en producción.', 'Password-free demo sign-in with synthetic data. Not for production.'),
        'role': {'ESTUDIANTE': P('Estudiante', 'Student'), 'BIENESTAR': P('Bienestar', 'Wellbeing')},
    },
    'settings': {
        'language': P('Idioma', 'Language'), 'themeLabel': P('Tema', 'Theme'),
        'theme': {'light': P('Claro', 'Light'), 'dark': P('Oscuro', 'Dark'), 'system': P('Sistema', 'System')},
        'accentLabel': P('Color de acento', 'Accent colour'),
        'accent': {'teal': P('Verde azulado', 'Teal'), 'blue': P('Azul', 'Blue'), 'violet': P('Violeta', 'Violet'), 'rose': P('Rosa', 'Rose')},
    },
    'chart': {'showTable': P('Ver tabla de datos', 'Show data table'), 'hideTable': P('Ocultar tabla', 'Hide table')},
    'sql': {
        'show': P('Ver consulta SQL', 'View SQL query'), 'title': P('Consulta SQL', 'SQL query'),
        'hint': P('Es la consulta que calcula el dato sobre el data mart; puedes ejecutarla en SSMS o en el laboratorio.', 'This query computes the figure on the data mart; run it in SSMS or in the lab.'),
        'openLab': P('Abrir en el laboratorio', 'Open in SQL lab'),
    },
    'oe': {
        'OE1': P('Bienestar subjetivo y su evolución', 'Subjective wellbeing and its trend'), 'OE2': P('Interacción social significativa', 'Meaningful social interaction'),
        'OE3': P('Actividad física y autocuidado', 'Physical activity and self-care'), 'OE4': P('Detección de estudiantes con bajo bienestar', 'Detecting students with low wellbeing'),
    },
    'overview': {
        'title': P('Resumen ejecutivo', 'Executive summary'),
        'subtitle': P('Periodo {{periodo}} · última medición con encuestas: {{ultima}}', 'Term {{periodo}} · latest wave with surveys: {{ultima}}'),
        'toReports': P('Ver los 8 reportes', 'See the 8 reports'), 'trend': P('Evolución por medición', 'Trend by wave'), 'overall': P('Todas las escuelas', 'All schools'),
        'heatmap': P('Mapa de calor Escuela × Medición', 'School × wave heatmap'), 'findings': P('Hallazgos', 'Findings'),
        'thresholdsNote': P('Los umbrales son propuestas del equipo y se calibrarán con la encuesta piloto. Las asociaciones son descriptivas.', 'Thresholds are team proposals to be calibrated with a pilot survey. Associations are descriptive.'),
    },
    'findings': {
        'red': P('{{id}} {{name}} está en rojo: {{value}} (meta {{goal}}).', '{{id}} {{name}} is red: {{value}} (goal {{goal}}).'),
        'worst': P('{{id}}: {{school}} tiene el valor menos favorable en la medición {{wave}} ({{value}}).', '{{id}}: {{school}} has the least favourable value in wave {{wave}} ({{value}}).'),
        'up': P('{{id}} mejora {{delta}} entre las mediciones {{prev}} y {{last}}.', '{{id}} improves {{delta}} from wave {{prev}} to {{last}}.'),
        'down': P('{{id}} empeora {{delta}} entre las mediciones {{prev}} y {{last}}.', '{{id}} worsens {{delta}} from wave {{prev}} to {{last}}.'),
    },
    'reports': {
        'title': P('Reportes de gestión', 'Management reports'),
        'subtitle': P('Los ocho reportes del informe, calculados desde el data mart.', 'The eight reports of the study, computed from the data mart.'),
        'report': P('Reporte', 'Report'), 'measures': P('Medidas', 'Measures'),
        'kNote': P('Una «k» indica un grupo con menos de 5 estudiantes, oculto por privacidad.', 'A “k” marks a group under 5 students, hidden for privacy.'),
        'short': L('Satisfacción|Satisfaction', 'Evolución|Trend', 'Interacción|Interaction', 'Actividad|Activity', 'Semanal|Weekly', 'Integral|Overall', 'Niveles|Levels', 'Acompañamiento|Support'),
    },
    'fact': {
        'bienestar': P('Bienestar subjetivo', 'Subjective wellbeing'), 'dominio': P('Suficiencia por dominio', 'Sufficiency by domain'), 'interaccion': P('Interacción social', 'Social interaction'), 'actividad': P('Actividad física', 'Physical activity'),
        'habito': P('Hábitos semanales', 'Weekly habits'), 'seguimiento': P('Seguimiento', 'Follow-up'), 'recomendacion': P('Recomendaciones', 'Recommendations'),
    },
    'explorer': {
        'title': P('Explorador analítico', 'Analytic explorer'),
        'subtitle': P('Elige una medida, arrastra dimensiones y baja o sube de nivel. Solo se permiten cruces válidos.', 'Pick a measure, drag dimensions and drill. Only valid crossings are allowed.'),
        'measure': P('Medida', 'Measure'), 'denominator': P('Dividir entre (conteo)', 'Divide by (count)'), 'sum': P('Solo la suma', 'Sum only'), 'dimensions': P('Dimensiones', 'Dimensions'),
        'rows': P('Filas', 'Rows'), 'cols': P('Columnas', 'Columns'), 'rowShort': P('Fila', 'Row'), 'colShort': P('Col', 'Col'), 'dropHere': P('Arrastra una dimensión', 'Drag a dimension here'),
        'invalid': P('Cruce no válido para {{measure}} según la matriz medidas × dimensiones', 'Invalid crossing for {{measure}} per the measures × dimensions matrix'),
        'slicers': P('Segmentadores', 'Slicers'), 'slicerDim': P('Dimensión a filtrar', 'Dimension to filter'), 'slicerValue': P('Agregar valor', 'Add value'),
        'chart': P('Tipo de gráfico', 'Chart type'), 'kind': {'bar': P('Barras', 'Bars'), 'line': P('Líneas', 'Lines'), 'heatmap': P('Calor', 'Heatmap'), 'table': P('Tabla', 'Table')},
        'onClick': P('Al hacer clic:', 'On click:'), 'click': {'drill': P('Bajar de nivel', 'Drill down'), 'cross': P('Filtro cruzado', 'Cross filter')},
        'drillUp': P('Subir de nivel', 'Drill up'), 'value': P('Valor', 'Value'), 'linked': P('Vista vinculada', 'Linked view'), 'linkedBy': P('Desglosar por', 'Break down by'),
        'pickOther': P('Elige otra dimensión para desglosar.', 'Pick another dimension.'), 'domains': P('dominios', 'domains'), 'cycle': P('Ciclo', 'Cycle'),
    },
    'followState': {'ABIERTO': P('Abierto', 'Open'), 'EN_CONTACTO': P('En contacto', 'In contact'), 'DERIVADO': P('Derivado', 'Referred'), 'CERRADO': P('Cerrado', 'Closed')},
    'rule': {
        'ALR_SWLS_BAJO': P('Satisfacción con la vida baja', 'Low life satisfaction'), 'ALR_DOMINIOS': P('Dominios de bienestar insuficientes', 'Insufficient wellbeing domains'),
        'ALR_CAIDA': P('Caída del puntaje de satisfacción', 'Drop in satisfaction score'),
    },
    'follow': {
        'title': P('Seguimiento de estudiantes', 'Student follow-up'), 'subtitle': P('Un seguimiento por cada regla de alerta cumplida.', 'One follow-up per alert rule met.'),
        'privacy': P('Solo aparecen estudiantes cuyo consentimiento vigente autoriza el contacto. Se muestran con código seudonimizado.', 'Only students whose current consent authorises contact are listed, by pseudonymous code.'),
        'generate': P('Generar seguimientos', 'Generate follow-ups'), 'generated': P('Seguimientos nuevos: {{count}}', 'New follow-ups: {{count}}'),
        'state': P('Estado', 'Status'), 'allStates': P('Todos los estados', 'All statuses'), 'count': P('{{count}} seguimientos', '{{count}} follow-ups'),
        'empty': P('No hay seguimientos con ese criterio', 'No follow-ups match'), 'fromWave': P('Medición {{n}}', 'Wave {{n}}'), 'opened': P('Abierto el', 'Opened'),
        'last': P('Última medición {{n}}: SWLS {{swls}} · {{dom}}/3 dominios', 'Latest wave {{n}}: SWLS {{swls}} · {{dom}}/3 domains'),
        'noOwner': P('Sin responsable', 'Unassigned'), 'manage': P('Gestionar', 'Manage'), 'view': P('Ver', 'View'), 'edit': P('Gestionar seguimiento', 'Manage follow-up'),
        'owner': P('Responsable', 'Owner'), 'closeDate': P('Fecha de cierre', 'Closing date'), 'note': P('Observación', 'Note'),
        'noteHint': P('Máximo 500 caracteres. Evita datos clínicos o que identifiquen a la persona.', 'Up to 500 characters. Avoid clinical or identifying data.'),
        'saved': P('Seguimiento actualizado', 'Follow-up updated'),
    },
    'recsAdmin': {
        'title': P('Recomendaciones emitidas', 'Recommendations issued'), 'subtitle': P('Resultados agregados por categoría, origen y estado.', 'Aggregates by category, source and status.'),
        'total': P('Total emitidas', 'Total issued'),
        'note': P('El índice de aplicación mide el uso que declara el estudiante, no el efecto en su bienestar. Para ver si quienes aplican mejoran más, mira el Reporte 8, bloque B (asociación descriptiva, no causal). Los datos provienen del mart: ejecuta el ETL para ver los últimos cambios.', 'The uptake index measures self-reported use, not the effect on wellbeing. To see whether those who apply improve more, see Report 8 block B (a descriptive, non-causal association). Data comes from the mart: run the ETL to see the latest changes.'),
        'index': P('Índice de aplicación (declarado)', 'Uptake index (self-reported)'), 'toReport': P('Ver el análisis en el Reporte 8', 'See the analysis in Report 8'),
        'helps': P('¿Ayudan las recomendaciones?', 'Do recommendations help?'), 'useOf': P('Cambio neto del SWLS (KPI-05) según el uso', 'Net SWLS change (KPI-05) by use'),
        'helpsHint': P('Compara el cambio de bienestar de quienes aplicaron recomendaciones con el de quienes no (Reporte 8, bloque B).', 'Compares the wellbeing change of students who applied recommendations with those who did not (Report 8, block B).'),
        'helpsNote': P('Es una asociación descriptiva, no una prueba de causalidad: quien aplica puede ser quien ya venía mejorando. «k» = suprimido por anonimato.', 'A descriptive association, not proof of causality: those who apply may already be improving. “k” = suppressed by anonymity.'),
        'byCategory': P('Por categoría', 'By category'), 'bySource': P('Por origen', 'By source'), 'byState': P('Por estado', 'By status'),
    },
    'interp': {
        'run': P('Interpretar con IA', 'Interpret with AI'), 'again': P('Interpretar de nuevo', 'Interpret again'), 'running': P('Interpretando…', 'Interpreting…'),
        'byAi': P('Redactado con IA ({{name}})', 'Written with AI ({{name}})'), 'byRules': P('Lectura por reglas del sistema', 'Reading by system rules'),
        'fallback': P('La IA no respondió; se usaron las reglas.', 'AI did not respond; rules were used.'),
        'level': P('Nivel orientativo de atención', 'Guidance attention level'), 'levels': {'BAJO': P('bajo', 'low'), 'MEDIO': P('medio', 'medium'), 'ALTO': P('alto', 'high')},
        'reasons': P('Por qué', 'Why'), 'attention': P('Puntos de atención', 'Points of attention'),
        'studentTitle': P('¿Qué dicen mis resultados?', 'What do my results say?'),
        'studentHint': P('La IA explica en palabras tus indicadores. Solo recibe su estado, sin tu identidad.', 'AI explains your indicators in plain words. It only receives their status, never your identity.'),
        'overviewTitle': P('Lectura del resumen con IA', 'AI reading of the summary'), 'reportTitle': P('Lectura del Reporte {{n}} con IA', 'AI reading of Report {{n}}'),
        'helpsTitle': P('Lectura con IA: ¿quienes aplican mejoran más?', 'AI reading: do those who apply improve more?'),
        'adminHint': P('Solo se envían datos agregados con anonimato k; la IA no calcula, solo interpreta lo que muestra la pantalla.', 'Only aggregated k-anonymous data is sent; AI does not calculate, it only interprets what the screen shows.'),
    },
    'recValue': {
        'Interacción': P('Interacción', 'Interaction'), 'Actividad': P('Actividad', 'Activity'), 'Autocuidado': P('Autocuidado', 'Self-care'), 'Apoyo': P('Apoyo', 'Support'),
        'Regla': P('Regla', 'Rule'), 'IA': P('IA', 'AI'), 'Nueva': P('Nueva', 'New'), 'Vista': P('Vista', 'Seen'), 'Aplicada': P('Aplicada', 'Applied'), 'Descartada': P('Descartada', 'Dismissed'),
    },
    'drivers': {
        'title': P('¿Qué se asocia con más bienestar?', 'What goes with higher wellbeing?'),
        'subtitle': P('Asociaciones descriptivas entre hábitos y satisfacción con la vida en el periodo.', 'Descriptive associations between habits and life satisfaction in the term.'),
        'warning': P('Correlación no es causalidad.', 'Correlation is not causation.'),
        'warningDetail': P('Un hábito asociado a más satisfacción no demuestra que la produzca; puede ocurrir al revés o por otro factor.', 'A habit linked to higher satisfaction does not prove it causes it; the direction may be reversed or due to another factor.'),
        'ties': P('Vínculos', 'Social ties'), 'activities': P('Actividades', 'Activities'),
        'rankHint': P('SWLS promedio de la mitad de estudiantes con más {{unit}} menos el de la mitad con menos.', 'Mean SWLS of the half with more {{unit}} minus the half with less.'),
        'hoursWeek': P('horas por semana', 'hours per week'), 'minutesWeek': P('minutos por semana', 'minutes per week'), 'group': P('Grupo', 'Group'),
        'more': P('SWLS (más)', 'SWLS (more)'), 'less': P('SWLS (menos)', 'SWLS (less)'), 'diff': P('Diferencia', 'Difference'),
        'habitsTitle': P('¿Cumplir la meta de cada hábito se acompaña de más satisfacción?', 'Does meeting each habit goal go with higher satisfaction?'),
        'habitsHint': P('SWLS promedio de los estudiantes según el semáforo de su hábito (mismas metas que los KPI-06, KPI-07 y KPI-09). ρ es la correlación de Spearman con el SWLS.', 'Mean SWLS of students by the traffic light of their habit (same goals as KPI-06, KPI-07 and KPI-09). ρ is the Spearman correlation with SWLS.'),
        'band': P('Semáforo', 'Light'), 'weak': P('débil', 'weak'), 'moderate': P('moderada', 'moderate'), 'strong': P('fuerte', 'strong'),
        'marker': P('Marcador de salud física del modelo: los días semanales de actividad física (KPI-07), que el estudiante registra cada semana. No se mide una variable clínica.', 'Physical-health marker of the model: weekly days of physical activity (KPI-07), logged by the student each week. No clinical variable is measured.'),
        'matrix': P('Correlación de Spearman', 'Spearman correlation'), 'matrixHint': P('Una observación por estudiante (n = {{n}}).', 'One observation per student (n = {{n}}).'),
    },
    'etl': {
        'title': P('Centro de ETL y calidad', 'ETL and quality centre'), 'subtitle': P('Ejecuta usp_ETL_Completo y revisa la auditoría y las reglas de calidad.', 'Run usp_ETL_Completo and review the audit and quality rules.'),
        'run': P('Ejecutar ETL', 'Run ETL'), 'done': P('ETL completado en {{s}} s', 'ETL finished in {{s}} s'),
        'stats': P('Leídas {{read}} · insertadas o actualizadas {{ins}} · rechazadas {{rej}} · {{ms}} ms', 'Read {{read}} · inserted or updated {{ins}} · rejected {{rej}} · {{ms}} ms'),
        'quality': P('Reglas de calidad', 'Quality rules'), 'ok': P('Sin fallas ({{total}} revisados)', 'No issues ({{total}} checked)'), 'fail': P('{{n}} de {{total}} por revisar', '{{n}} of {{total}} to review'),
        'history': P('Historial de ejecuciones', 'Run history'), 'step': P('Paso', 'Step'), 'start': P('Inicio', 'Start'), 'read': P('Leídas', 'Read'),
        'inserted': P('Insertadas', 'Inserted'), 'rejected': P('Rechazadas', 'Rejected'), 'status': P('Estado', 'Status'),
    },
    'config': {
        'title': P('Reglas y umbrales', 'Rules and thresholds'), 'subtitle': P('Calibra la suficiencia, las alertas y el semáforo.', 'Calibrate sufficiency, alerts and traffic lights.'),
        'warning': P('Estos cambios modifican el semáforo, las alertas y las recomendaciones. Después de cambiar reglas vuelve a ejecutar el ETL para recalcular el data mart.', 'These changes alter lights, alerts and recommendations. After changing rules, run the ETL again to recompute the data mart.'),
        'toEtl': P('Ir al ETL', 'Go to ETL'), 'rules': P('Reglas', 'Rules'),
        'type': {'SUFICIENCIA': P('Suficiencia', 'Sufficiency'), 'ALERTA': P('Alerta', 'Alert'), 'CAMBIO': P('Cambio entre mediciones', 'Change between waves'), 'RECOMENDACION': P('Recomendaciones por regla', 'Rule-based recommendations')}, 'saveRules': P('Guardar reglas', 'Save rules'),
        'thresholds': P('Umbrales del semáforo', 'Traffic-light thresholds'), 'proposal': P('Son propuestas del equipo que se calibrarán con una encuesta piloto.', 'Team proposals to be calibrated with a pilot survey.'),
        'lower': P('Menor es mejor', 'Lower is better'), 'higher': P('Mayor es mejor', 'Higher is better'), 'saveThresholds': P('Guardar umbrales', 'Save thresholds'), 'saved': P('Configuración guardada', 'Settings saved'),
        'ai': {
            'title': P('Asistente de IA', 'AI assistant'),
            'intro': P('Elige quién redacta las recomendaciones. Las reglas del sistema deciden qué indicadores están en riesgo; la IA solo redacta y, si falla o no responde, se usan las reglas.', 'Choose who writes the recommendations. System rules decide which indicators are at risk; AI only writes the text and, if it fails or does not answer, the rules are used.'),
            'provider': P('Proveedor', 'Provider'), 'free': P('Con capa gratuita o local', 'Free tier or local'), 'paid': P('De pago', 'Paid'),
            'model': P('Modelo', 'Model'), 'baseUrl': P('URL base de la API', 'API base URL'), 'region': P('Región de AWS', 'AWS region'),
            'baseOptional': P('Opcional: déjala vacía para usar la oficial.', 'Optional: leave empty to use the official one.'),
            'key': P('Clave de API', 'API key'), 'keyStored': P('Hay una clave guardada (termina en {{end}}). Escribe otra solo para reemplazarla.', 'A key is stored (ends in {{end}}). Type another only to replace it.'),
            'keyNeeded': P('Obligatoria. Se guarda cifrada y nunca se vuelve a mostrar.', 'Required. Stored encrypted and never shown again.'), 'keyOptional': P('Opcional para este proveedor.', 'Optional for this provider.'),
            'deleteKey': P('Borrar la clave guardada', 'Delete the stored key'),
            'privacy': P('Al proveedor solo se envía el estado de los indicadores, sin identidad del estudiante.', 'Only indicator status is sent to the provider, never student identity.'),
            'models': P('Ver modelos disponibles', 'Show available models'), 'listing': P('Consultando…', 'Checking…'),
            'modelsFound': P('{{n}} modelos disponibles con tu clave. Toca uno para usarlo y guarda el asistente.', '{{n}} models available with your key. Tap one to use it, then save the assistant.'),
            'modelsFail': P('No se pudo listar los modelos: {{error}}', 'Could not list models: {{error}}'),
            'save': P('Guardar asistente', 'Save assistant'), 'test': P('Probar conexión', 'Test connection'), 'testing': P('Probando…', 'Testing…'),
            'testOk': P('Conexión correcta ({{ms}} ms). Ejemplo de respuesta:', 'Connection OK ({{ms}} ms). Sample reply:'), 'testFail': P('No se pudo conectar: {{error}}', 'Could not connect: {{error}}'),
        },
    },
    'lab': {
        'title': P('Laboratorio SQL', 'SQL lab'), 'subtitle': P('Demuestra los indicadores consultando el data mart.', 'Prove the indicators by querying the data mart.'),
        'examples': P('Consultas de ejemplo', 'Sample queries'), 'editor': P('Consulta SQL', 'SQL query'),
        'rules': P('Solo un SELECT sobre el mart · máx. 500 filas y 8 s · Ctrl+Enter ejecuta.', 'A single SELECT on the mart · max 500 rows and 8 s · Ctrl+Enter runs.'),
        'run': P('Ejecutar', 'Run'), 'result': P('{{count}} filas en {{ms}} ms', '{{count}} rows in {{ms}} ms'), 'truncated': P('resultado recortado a {{limit}} filas', 'truncated to {{limit}} rows'),
    },
    'evidence': {
        'title': P('Evidencia y metodología', 'Evidence and methodology'), 'subtitle': P('Antecedentes, marco de referencia y trazabilidad de objetivos a tablas.', 'Prior studies, reference framework and objective-to-table traceability.'),
        'spanishOnly': P('El contenido se muestra en español, como en el informe.', 'Content is shown in Spanish, as in the report.'),
        'antecedents': P('Antecedentes (5)', 'Prior studies (5)'), 'framework': P('Marco de referencia', 'Reference framework'),
        'frameworkNote': P('Las fuentes del marco son referencias conceptuales y metodológicas, no antecedentes empíricos.', 'Framework sources are conceptual and methodological references, not empirical prior studies.'),
        'trace': P('Trazabilidad antecedentes → objetivos → KPI', 'Traceability studies → objectives → KPI'), 'kpiTrace': P('Trazabilidad objetivo → KPI → medida → tabla', 'Traceability objective → KPI → measure → table'),
        'measures': P('Definición de las 24 medidas', 'Definition of the 24 measures'), 'limits': P('Límites y riesgos', 'Limits and risks'), 'references': P('Referencias', 'References'),
        'source': P('Fuente', 'Source'), 'design': P('Diseño y muestra', 'Design and sample'), 'variables': P('Variables', 'Variables'), 'finding': P('Hallazgo o aporte', 'Finding'),
        'use': P('Uso en el proyecto', 'Use in the project'), 'dimension': P('Variable o dimensión', 'Variable or dimension'), 'objective': P('Objetivo', 'Objective'),
        'formula': P('Fórmula (Σ ÷ Σ)', 'Formula (Σ ÷ Σ)'), 'table': P('Tabla', 'Table'), 'measure': P('Medida', 'Measure'), 'origin': P('Origen en el OLTP', 'OLTP origin'), 'calc': P('Cálculo', 'Calculation'),
    },
    'consent': {
        'title': P('Consentimiento informado', 'Informed consent'), 'intro': P('Antes de participar, lee este consentimiento.', 'Before taking part, read this consent.'),
        'accept': P('He leído el texto y acepto participar.', 'I have read the text and agree to take part.'),
        'follow': P('Autorizo que el equipo de bienestar me contacte si mis resultados indican que podría necesitar apoyo.', 'I authorise the wellbeing team to contact me if my results suggest I may need support.'),
        'followHint': P('Es opcional y puedes retirarlo cuando quieras.', 'Optional; you can withdraw it any time.'), 'continue': P('Continuar', 'Continue'), 'saved': P('Tu decisión quedó registrada', 'Your choice was recorded'),
    },
    'support': {
        'title': P('Puedes recibir acompañamiento', 'Support is available'),
        'text': P('Acude a la oficina de bienestar universitario de tu universidad para conversar sobre cómo te sientes. Si estás en una situación de emergencia, busca ayuda inmediata en un servicio de salud.', 'Visit your university wellbeing office to talk about how you feel. In an emergency, seek immediate help from a health service.'),
        'disclaimer': P('Esta herramienta no diagnostica; solo señala cuándo conviene conversar.', 'This tool does not diagnose; it only flags when a conversation may help.'),
    },
    'student': {
        'peaksTitle': P('¿Qué había detrás de cada medición?', 'What was behind each wave?'), 'peak': P('tu mejor medición', 'your best wave'),
        'peaksHint': P('Promedio de tus hábitos en las 4 semanas previas a cada encuesta, junto a tu satisfacción (SWLS). Es una lectura descriptiva, no una prueba de causa.', 'Average of your habits over the 4 weeks before each survey, next to your satisfaction (SWLS). A descriptive reading, not proof of cause.'),
        'title': P('Mis resultados', 'My results'), 'subtitle': P('Solo tú ves tus resultados individuales.', 'Only you see your individual results.'), 'toSurvey': P('Ir a la encuesta', 'Go to survey'),
        'noSurveys': P('Aún no tienes encuestas', 'No surveys yet'), 'noSurveysHint': P('Responde la encuesta cuando haya una medición abierta.', 'Answer the survey when a wave is open.'),
        'latest': P('Medición {{n}} · {{date}}', 'Wave {{n}} · {{date}}'), 'satisfaction': P('Satisfacción', 'Satisfaction'), 'affect': P('Afecto', 'Affect'), 'flourishing': P('Florecimiento', 'Flourishing'),
        'vsPrev': P('vs. medición anterior', 'vs previous wave'), 'positive': P('Afecto positivo', 'Positive affect'), 'negative': P('Afecto negativo', 'Negative affect'), 'balance': P('Balance afectivo', 'Affect balance'),
        'domains': P('Dominios suficientes', 'Sufficient domains'), 'sufficient': P('Bienestar suficiente', 'Sufficient wellbeing'), 'insufficient': P('Bienestar no suficiente', 'Insufficient wellbeing'),
        'radar': P('Mis tres dominios', 'My three domains'), 'radarHint': P('Cada eje va de 0 a 100 según el rango de su escala.', 'Each axis runs 0–100 over its scale range.'), 'mine': P('Mis puntajes', 'My scores'),
        'domain': P('Dominio', 'Domain'), 'timeline': P('Mi evolución por medición', 'My trend by wave'), 'variation': P('Variación SWLS', 'SWLS change'),
        'habits': P('Mis hábitos (últimas {{n}} semanas cerradas)', 'My habits (last {{n}} closed weeks)'), 'hours': P('Horas significativas', 'Meaningful hours'),
        'hoursHint': P('por semana, valoradas con 4 o 5', 'per week, rated 4 or 5'), 'rating': P('Valoración de interacciones', 'Interaction rating'), 'minutes': P('Minutos de actividad', 'Activity minutes'),
        'minutesHint': P('por semana', 'per week'), 'days': P('Días de actividad física', 'Physical activity days'), 'daysHint': P('por semana, con 10 minutos o más', 'per week, 10 minutes or more'), 'perWeek': P('por semana', 'per week'),
        'streak': {
            'actividad_one': P('{{count}} semana seguida con actividad', '{{count}} week in a row with activity'), 'actividad_other': P('{{count}} semanas seguidas con actividad', '{{count}} weeks in a row with activity'),
            'interaccion_one': P('{{count}} semana seguida con interacción suficiente', '{{count}} week in a row with enough interaction'), 'interaccion_other': P('{{count}} semanas seguidas con interacción suficiente', '{{count}} weeks in a row with enough interaction'),
        },
    },
    'survey': {
        'title': P('Encuesta de bienestar', 'Wellbeing survey'), 'wave': P('Medición {{n}} · {{term}} · abierta hasta el {{date}}', 'Wave {{n}} · {{term}} · open until {{date}}'),
        'step': P('Parte {{n}} de {{total}}', 'Part {{n}} of {{total}}'), 'progress': P('Avance de la encuesta', 'Survey progress'), 'missing': P('Responde todas las preguntas de esta parte.', 'Answer every question in this part.'),
        'submit': P('Enviar encuesta', 'Submit survey'), 'sent': P('Encuesta registrada. ¡Gracias!', 'Survey saved. Thank you!'), 'already': P('Ya respondiste la medición {{n}}', 'You already answered wave {{n}}'),
        'noWave': P('No hay una medición abierta hoy', 'No wave is open today'), 'next': P('La medición {{n}} abre el {{date}}.', 'Wave {{n}} opens on {{date}}.'),
        'newRecs': P('Tienes recomendaciones nuevas: {{count}}', 'New recommendations: {{count}}'), 'seeResults': P('Ver mis resultados', 'See my results'),
        'SWLS': {'title': P('Satisfacción con la vida (SWLS)', 'Satisfaction with life (SWLS)'), 'intro': P('Indica tu grado de acuerdo con cada afirmación.', 'Rate how much you agree with each statement.'),
                 'labels': L('Totalmente en desacuerdo|Strongly disagree', 'En desacuerdo|Disagree', 'Ligeramente en desacuerdo|Slightly disagree', 'Ni de acuerdo ni en desacuerdo|Neither agree nor disagree', 'Ligeramente de acuerdo|Slightly agree', 'De acuerdo|Agree', 'Totalmente de acuerdo|Strongly agree')},
        'SPANE': {'title': P('Experiencia positiva y negativa (SPANE)', 'Positive and negative experience (SPANE)'),
                  'intro': P('Piensa en lo que has hecho y experimentado durante las últimas 4 semanas. ¿Con qué frecuencia sentiste cada emoción?', 'Think about what you have done and experienced during the past 4 weeks. How often did you feel each emotion?'),
                  'labels': L('Muy raramente o nunca|Very rarely or never', 'Raramente|Rarely', 'A veces|Sometimes', 'A menudo|Often', 'Muy a menudo o siempre|Very often or always')},
        'FLOR': {'title': P('Escala de Florecimiento', 'Flourishing Scale'), 'intro': P('Indica tu grado de acuerdo con cada afirmación.', 'Rate how much you agree with each statement.'),
                 'labels': L('Muy en desacuerdo|Strongly disagree', 'En desacuerdo|Disagree', 'Ligeramente en desacuerdo|Slightly disagree', 'Ni de acuerdo ni en desacuerdo|Neither agree nor disagree', 'Ligeramente de acuerdo|Slightly agree', 'De acuerdo|Agree', 'Muy de acuerdo|Strongly agree')},
    },
    'logs': {
        'title': P('Mi registro semanal', 'My weekly log'), 'subtitle': P('Registra durante la semana y ciérrala al terminar.', 'Log during the week and close it when it ends.'),
        'tab': {'interaction': P('Interacción', 'Interaction'), 'activity': P('Actividad', 'Activity'), 'week': P('Cierre', 'Close week')},
        'whenInteraction': P('¿Cuándo ocurrió la interacción?', 'When did the interaction happen?'), 'who': P('¿Con quién interactuaste?', 'Who did you interact with?'), 'how': P('¿Cómo fue la interacción?', 'How was it?'),
        'hours': P('¿Cuántas horas duró?', 'How many hours?'), 'hoursHint': P('Mayor que 0 y hasta 24 horas.', 'More than 0, up to 24 hours.'),
        'rating': P('¿Cuánto te hizo sentir acompañado/a o escuchado/a?', 'How accompanied or heard did you feel?'), 'ratingHint': P('1 = nada, 5 = mucho. Es significativa si es 4 o 5.', '1 = not at all, 5 = a lot. Meaningful if 4 or 5.'),
        'saveInteraction': P('Guardar interacción', 'Save interaction'), 'savedInteraction': P('Interacción registrada', 'Interaction saved'),
        'whenActivity': P('¿Cuándo realizaste la actividad?', 'When did you do it?'), 'what': P('¿Qué hiciste?', 'What did you do?'), 'intensity': P('intensidad', 'intensity'),
        'minutes': P('¿Cuántos minutos duró?', 'How many minutes?'), 'minutesHint': P('De 1 a 600. Cuenta como día de actividad física desde 10 minutos.', '1 to 600. Counts as an activity day from 10 minutes.'),
        'saveActivity': P('Guardar actividad', 'Save activity'), 'savedActivity': P('Actividad registrada', 'Activity saved'),
        'weekIntro': P('Cierra cada semana aunque no hayas tenido interacciones ni actividades: así cuenta como cero.', 'Close every week even with nothing to log, so it counts as zero.'),
        'counts': P('Interacciones: {{i}} · Actividades: {{a}}', 'Interactions: {{i}} · Activities: {{a}}'), 'isClosed': P('Cerrada', 'Closed'), 'close': P('Cerrar semana', 'Close week'), 'inProgress': P('En curso', 'In progress'),
        'confirm': P('¿Registraste todo lo que hiciste esta semana? Solo se puede cerrar una vez.', 'Did you log everything this week? It can only be closed once.'),
        'emptyWeek': P('Esta semana no tiene registros: se contará como cero.', 'This week has no entries: it will count as zero.'), 'confirmYes': P('Sí, cerrar', 'Yes, close'), 'closed': P('Semana cerrada', 'Week closed'),
    },
    'myRecs': {
        'title': P('Mis recomendaciones', 'My recommendations'), 'subtitle': P('Sugerencias prácticas a partir de tus indicadores. No son un diagnóstico.', 'Practical suggestions from your indicators. Not a diagnosis.'),
        'generate': P('Pedir nuevas recomendaciones', 'Get new recommendations'), 'generated': P('Recomendaciones nuevas: {{count}}', 'New recommendations: {{count}}'),
        'providerAi': P('Redactadas con inteligencia artificial ({{name}}).', 'Written with artificial intelligence ({{name}}).'),
        'providerRules': P('Redactadas con reglas del sistema, sin enviar datos fuera.', 'Written by system rules; no data leaves the system.'),
        'privacy': P('Solo se usa el estado de tus indicadores, sin tu identidad.', 'Only your indicator status is used, without your identity.'), 'fallback': P('La IA no respondió; se usaron las reglas.', 'AI did not respond; rules were used.'),
        'show': P('Mostrar', 'Show'), 'pendientes': P('Pendientes', 'Pending'), 'todas': P('Todas', 'All'), 'empty': P('No hay recomendaciones aquí', 'No recommendations here'),
        'emptyHint': P('Pide nuevas o revisa «Todas».', 'Get new ones or check “All”.'),
        'mark': {'VISTA': P('Marcar vista', 'Mark seen'), 'APLICADA': P('La apliqué', 'I applied it'), 'DESCARTADA': P('Descartar', 'Dismiss')}, 'saved': P('Estado actualizado', 'Status updated'),
    },
    'category': {'INTERACCION': P('Interacción', 'Interaction'), 'ACTIVIDAD': P('Actividad', 'Activity'), 'AUTOCUIDADO': P('Autocuidado', 'Self-care'), 'APOYO': P('Apoyo', 'Support')},
    'source': {'REGLA': P('Regla del sistema', 'System rule'), 'IA': P('Inteligencia artificial', 'Artificial intelligence')},
    'recState': {'NUEVA': P('Nueva', 'New'), 'VISTA': P('Vista', 'Seen'), 'APLICADA': P('Aplicada', 'Applied'), 'DESCARTADA': P('Descartada', 'Dismissed')},
    'myFollow': {
        'title': P('Mi seguimiento', 'My follow-up'), 'subtitle': P('Estado del acompañamiento y tu autorización.', 'Support status and your authorisation.'), 'empty': P('No tienes seguimientos', 'You have no follow-ups'),
        'emptyHint': P('Si una medición activa una alerta y autorizas el contacto, aparecerá aquí.', 'If a wave raises an alert and you authorise contact, it shows here.'), 'closedOn': P('cerrado el', 'closed'),
        'accepted': P('Autorizas que el equipo de bienestar te contacte.', 'You authorise the wellbeing team to contact you.'), 'notAccepted': P('No autorizas el contacto del equipo de bienestar.', 'You do not authorise contact from the wellbeing team.'),
        'since': P('registrado el {{date}}, versión {{version}}', 'recorded {{date}}, version {{version}}'), 'withdraw': P('Retirar autorización', 'Withdraw authorisation'),
        'accept': P('Autorizar el seguimiento', 'Authorise follow-up'), 'readText': P('Leer el texto completo', 'Read the full text'),
    },
}


def pick(o, i):
    return {k: pick(v, i) if isinstance(v, dict) else v[i] for k, v in o.items()}


here = os.path.dirname(os.path.abspath(__file__))
for i, name in enumerate(['es', 'en']):
    with io.open(os.path.join(here, '..', 'src', 'i18n', name + '.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(json.dumps(pick(T, i), ensure_ascii=False, indent=2) + '\n')
print('ok')
