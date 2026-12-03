/* Contenido tomado del informe Informe_BI_Bienestar_Subjetivo_Final (Tablas 1, 3, 4, 16 y Referencias). */
export const ANTECEDENTS: string[][] = [
  [
    "Liu (2022)",
    "Longitudinal, 3 mediciones en 1 año; N = 972",
    "Satisfacción con la vida (SWLS), emociones, depresión, ansiedad",
    "SWLS con α = .92–.93; promedio estable con diferencias iniciales; edad e ingresos asociados al bienestar",
    "Indicador de satisfacción vital; segmentación; olas"
  ],
  [
    "Zaninotto et al. (2025)",
    "Longitudinal (ELSA), personas de 50 años o más; N = 3,999",
    "Síntomas depresivos, satisfacción con la vida",
    "Depresión: 11.4 % → 27.2 % → 14.9 %; satisfacción vital β = −0.463 a finales de 2020",
    "Evaluación periódica; dimensión Tiempo"
  ],
  [
    "Caycho-Rodríguez et al. (2026)",
    "Ecuaciones estructurales; N = 310 adultos mayores (Perú)",
    "Soledad, depresión, satisfacción con la vida",
    "Soledad → satisfacción: β = −.478; soledad → depresión: β = .566",
    "Interacción social como factor de bienestar"
  ],
  [
    "Cárdenas Carbajal et al. (2026)",
    "Correlacional transversal; N = 212 universitarios (UNT)",
    "Actividad física (IPAQ adaptado), felicidad (SWLS)",
    "ρ = .207 y ρ = .201 (p < .01), magnitud baja",
    "Actividad física como variable accionable"
  ],
  [
    "Alarcón-Jouanet et al. (2024)",
    "Transversal en línea; ecuaciones estructurales y análisis multigrupo; N = 525 universitarios (Chile)",
    "Apoyo social percibido (familia, amistades, otras personas), salud autopercibida, satisfacción vital",
    "El apoyo de la familia se asocia con la satisfacción vital, directo y mediado por la salud autopercibida; el de amistades y otras personas varía según el grupo",
    "Interacción social como factor de satisfacción vital en universitarios; tipo de vínculo"
  ]
];
export const FRAMEWORK: string[][] = [
  [
    "Waldinger y Schulz (2023) (marco)",
    "Estudio longitudinal de desarrollo adulto de Harvard; no aporta cifras",
    "Relaciones sociales de calidad",
    "Los vínculos de calidad se asocian con una vida buena",
    "Interacción social significativa valorada por quien la vive"
  ],
  [
    "Diener et al. (1985; 2010) (marco)",
    "Escalas de medición; no son estudios de resultados",
    "SWLS (5 ítems), SPANE (12 ítems) y Escala de Florecimiento (8 ítems)",
    "Puntajes de 5 a 35, de −24 a +24 y de 8 a 56",
    "Instrumentos de la encuesta de bienestar"
  ],
  [
    "OPHI (2023) (marco)",
    "Resultados del Índice de Felicidad Nacional Bruta de Bután, 2022",
    "33 indicadores en nueve dominios",
    "Suficiencia en al menos 66 % de los indicadores; valor de 0.781",
    "Criterio de bienestar suficiente por dominios"
  ]
];
export const TRACE: string[][] = [
  [
    "Liu (2022)",
    "Satisfacción medida con la SWLS; emociones positivas y negativas; promedio estable con diferencias iniciales; edad e ingresos asociados",
    "Satisfacción y afecto; RangoEdad y RangoIngreso; OlaMedicion",
    "OE1",
    "KPI-01, KPI-02"
  ],
  [
    "Zaninotto et al. (2025)",
    "Caída y recuperación del bienestar; depresión que persiste",
    "Tiempo (mediciones repetidas); alerta por caída entre mediciones",
    "OE1, OE4",
    "KPI-01, KPI-05, KPI-08"
  ],
  [
    "Diener et al. (2010); OPHI (2023)",
    "El bienestar se mide con varios componentes; la suficiencia en dominios clasifica a las personas",
    "Afecto, florecimiento y bienestar suficiente",
    "OE1",
    "KPI-02, KPI-03, KPI-04"
  ],
  [
    "Caycho-Rodríguez et al. (2026)",
    "Soledad asociada a menor satisfacción y mayor depresión",
    "Interacción social",
    "OE2",
    "KPI-06"
  ],
  [
    "Alarcón-Jouanet et al. (2024)",
    "El apoyo social se asocia con la satisfacción vital en universitarios; el tipo de vínculo importa",
    "Interacción social (tipo de vínculo)",
    "OE2",
    "KPI-06, KPI-09"
  ],
  [
    "Cárdenas Carbajal et al. (2026)",
    "Actividad física asociada a mayor felicidad en universitarios de la UNT",
    "Actividad física; programa académico; intensidad",
    "OE3",
    "KPI-07"
  ],
  [
    "Waldinger y Schulz (2023)",
    "Importancia de las relaciones de calidad",
    "Interacción social significativa; valoración de las interacciones",
    "OE2",
    "KPI-06, KPI-09"
  ],
  [
    "Conjunto de fuentes",
    "Los factores se estudian por separado y sin una herramienta integrada",
    "Seguimiento y recomendaciones con IA no predictiva",
    "OE4",
    "KPI-08"
  ]
];
export const MEASURE_DEFS: string[][] = [
  [
    "PuntajeSWLS",
    "RESPUESTA.valor de los ítems de la SWLS",
    "Suma de las 5 respuestas de la encuesta (5 a 35)",
    "Hecho_Bienestar"
  ],
  [
    "AfectoPositivo",
    "RESPUESTA.valor de los ítems SPANE con subescala P",
    "Suma de 6 respuestas (6 a 30)",
    "Hecho_Bienestar"
  ],
  [
    "AfectoNegativo",
    "RESPUESTA.valor de los ítems SPANE con subescala N",
    "Suma de 6 respuestas (6 a 30)",
    "Hecho_Bienestar"
  ],
  [
    "BalanceAfectivo",
    "AfectoPositivo y AfectoNegativo",
    "AfectoPositivo menos AfectoNegativo (−24 a +24)",
    "Hecho_Bienestar"
  ],
  [
    "PuntajeFlorecimiento",
    "RESPUESTA.valor de los ítems de la Escala de Florecimiento",
    "Suma de 8 respuestas (8 a 56)",
    "Hecho_Bienestar"
  ],
  [
    "BienestarSuficiente",
    "PuntajeSWLS, BalanceAfectivo, PuntajeFlorecimiento y REGLA_BIENESTAR",
    "1 si al menos 2 de 3 dominios alcanzan su umbral; 0 si no",
    "Hecho_Bienestar"
  ],
  [
    "AlertaBienestar",
    "PuntajeSWLS, dominios suficientes y REGLA_BIENESTAR",
    "1 si el puntaje SWLS es menor que 20, o si hay uno o ningún dominio suficiente, o si cae 4 puntos o más respecto de la ola anterior",
    "Hecho_Bienestar"
  ],
  [
    "VariacionPuntajeSWLS",
    "ENCUESTA_BIENESTAR, OLA_MEDICION",
    "PuntajeSWLS de la ola actual menos el de la ola anterior del mismo estudiante",
    "Hecho_Bienestar"
  ],
  [
    "NroEncuestas",
    "ENCUESTA_BIENESTAR",
    "1 por cada encuesta con sus 25 respuestas",
    "Hecho_Bienestar"
  ],
  [
    "HorasSignificativas",
    "REGISTRO_INTERACCION.duracion_horas, valoracion",
    "duracion_horas si la valoración es 4 o 5; 0 en caso contrario",
    "Hecho_Interaccion"
  ],
  [
    "ValoracionInteraccion",
    "REGISTRO_INTERACCION.valoracion",
    "Valoración de cada interacción (1 a 5)",
    "Hecho_Interaccion"
  ],
  [
    "NroInteracciones",
    "REGISTRO_INTERACCION",
    "1 por cada interacción registrada",
    "Hecho_Interaccion"
  ],
  [
    "MinutosActividad",
    "REGISTRO_ACTIVIDAD.duracion_min",
    "Duración de cada actividad registrada",
    "Hecho_Actividad"
  ],
  [
    "HorasSemana",
    "REGISTRO_SEMANAL, REGISTRO_INTERACCION",
    "Suma de duracion_horas de las interacciones con valoración 4 o 5 de la semana cerrada; 0 si no hubo",
    "Hecho_HabitoSemanal"
  ],
  [
    "DiasActividadFisica",
    "REGISTRO_SEMANAL, REGISTRO_ACTIVIDAD, TIPO_ACTIVIDAD",
    "Fechas distintas de la semana con actividad física de al menos 10 minutos",
    "Hecho_HabitoSemanal"
  ],
  [
    "NroRegistrosSemana",
    "REGISTRO_SEMANAL",
    "1 por cada semana cerrada",
    "Hecho_HabitoSemanal"
  ],
  [
    "NroSeguimientos",
    "SEGUIMIENTO",
    "1 por cada seguimiento abierto",
    "Hecho_Seguimiento"
  ],
  [
    "NroSeguimientosCerrados",
    "SEGUIMIENTO.estado",
    "1 si el estado es Cerrado; 0 si no",
    "Hecho_Seguimiento"
  ],
  [
    "NroRecomendaciones",
    "RECOMENDACION",
    "1 por cada recomendación emitida",
    "Hecho_Recomendacion"
  ],
  [
    "NroRecomendacionesAplicadas",
    "RECOMENDACION.estado",
    "1 si el estudiante la marcó como aplicada; 0 si no",
    "Hecho_Recomendacion"
  ],
  [
    "CambioSWLS",
    "ENCUESTA_BIENESTAR, OLA_MEDICION, REGLA_BIENESTAR",
    "+1 si el PuntajeSWLS mejora CAMBIO_RELEVANTE puntos o más respecto de la ola anterior; −1 si empeora esos puntos o más; 0 si se mantiene o es la primera ola",
    "Hecho_Bienestar"
  ],
  [
    "NroConVariacion",
    "ENCUESTA_BIENESTAR",
    "1 si el estudiante tiene una ola anterior con la que comparar; 0 en la primera ola",
    "Hecho_Bienestar"
  ],
  [
    "DominioSuficiente",
    "PuntajeSWLS, BalanceAfectivo, PuntajeFlorecimiento y REGLA_BIENESTAR",
    "1 si el dominio (satisfacción, afecto o florecimiento) alcanza su umbral de suficiencia; 0 si no",
    "Hecho_Dominio"
  ],
  [
    "NroEvaluaciones",
    "ENCUESTA_BIENESTAR",
    "1 por cada dominio evaluado en una encuesta completa (3 por encuesta); denominador de la suficiencia por dominio",
    "Hecho_Dominio"
  ]
];
export const LIMITS: string[] = [
  "Dos de los estudios base (Zaninotto et al., 2025; Caycho-Rodríguez et al., 2026) corresponden a adultos mayores, por lo que se usan para respaldar la dirección de las relaciones y no para extrapolar magnitudes.",
  "El estudio de la UNT es correlacional y transversal.",
  "Los umbrales del semáforo y de las reglas son propuestas del equipo; se calibrarán con la encuesta piloto.",
  "Los datos de esta aplicación son sintéticos: no describen a estudiantes reales.",
  "Correlación no es causalidad: las asociaciones mostradas son descriptivas.",
  "El índice de aplicación de recomendaciones mide el uso que declara el estudiante, no el efecto en su bienestar; la comparación con quienes no las aplican es descriptiva."
];
export const REFERENCES: string[] = [
  "Alarcón-Jouanet, T., Orellana, L., Schnettler, B., Riquelme-Segura, L., Sepúlveda, J., y Reutter, K. (2024). Relaciones entre apoyo social, salud autopercibida y satisfacción vital: Una comparación entre estudiantes universitarios heterosexuales y LGB+ en Chile. Suma Psicológica, 31(2), 1–10. https://doi.org/10.14349/sumapsi.2024.v31.n2.1",
  "Cárdenas Carbajal, M. N., Alanya Pereyra, V. E., y Hoyos Pérez, D. Y. (2026). Actividad física y felicidad: Un estudio correlacional en estudiantes universitarios de la Universidad Nacional de Trujillo. EVSOS, 4(3), 84–105. https://doi.org/10.57175/evsos.v4i3.303",
  "Caycho-Rodríguez, T., Sánchez-Villena, A. R., Torales, J., Baños-Chaparro, J., Carranza Esteban, R., Reyes-Bossio, M., y Ventriglio, A. (2026). Soledad y satisfacción con la vida en adultos mayores del Perú: Efectos de mediación de la depresión. Revista del Nacional (Itauguá), 18, Artículo e1800108. https://doi.org/10.18004/rdn2026.e1800108",
  "Diener, E., Emmons, R. A., Larsen, R. J., y Griffin, S. (1985). The Satisfaction With Life Scale. Journal of Personality Assessment, 49(1), 71–75. https://doi.org/10.1207/s15327752jpa4901_13",
  "Diener, E., Wirtz, D., Tov, W., Kim-Prieto, C., Choi, D., Oishi, S., y Biswas-Diener, R. (2010). New well-being measures: Short scales to assess flourishing and positive and negative feelings. Social Indicators Research, 97(2), 143–156. https://doi.org/10.1007/s11205-009-9493-y",
  "Liu, T. (2022). Subjective well-being across one year of living through the COVID-19 pandemic: A 3-wave longitudinal study [Tesis de maestría, University of Houston]. https://hdl.handle.net/10657/13166",
  "Oxford Poverty and Human Development Initiative. (2023, 22 de mayo). Beyond GDP: Bhutan's pursuit of wellbeing and happiness revealed in latest GNH results. https://ophi.org.uk/ophi_stories/story-bhutan-gnh-2022",
  "Waldinger, R., y Schulz, M. (2023). The good life: Lessons from the world's longest scientific study of happiness (Harvard Study of Adult Development). Simon & Schuster. https://www.robertwaldinger.com/harvard-study/",
  "Zaninotto, P., Iob, E., Di Gessa, G., y Steptoe, A. (2025). Recovery of psychological wellbeing following the COVID-19 pandemic: A longitudinal analysis of the English Longitudinal Study of Ageing. Aging & Mental Health. https://doi.org/10.1080/13607863.2025.2450260"
];
