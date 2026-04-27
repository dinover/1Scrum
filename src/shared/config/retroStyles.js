export const RETRO_STYLES = {
  classic: {
    id: 'classic',
    name: 'Clásica',
    description: 'El formato tradicional: Continue, Stop, Start',
    emoji: '📋',
    color: 'violet',
    columns: [
      { id: 'continue', title: 'Continue', emoji: '➡️' },
      { id: 'stop', title: 'Stop', emoji: '🛑' },
      { id: 'start', title: 'Start', emoji: '🚀' }
    ]
  },
  likedLearnedLacked: {
    id: 'likedLearnedLacked',
    name: 'Me gustó, Aprendí, Faltó',
    description: 'Reflexioná sobre qué te gustó, qué aprendiste y qué faltó',
    emoji: '💭',
    color: 'blue',
    columns: [
      { id: 'liked', title: 'Me gustó', emoji: '👍' },
      { id: 'learned', title: 'Aprendí', emoji: '📚' },
      { id: 'lacked', title: 'Faltó', emoji: '❓' }
    ]
  },
  madSadGlad: {
    id: 'madSadGlad',
    name: 'Enojado, Triste, Contento',
    description: 'Expresá tus emociones sobre el proyecto o equipo',
    emoji: '😊',
    color: 'red',
    columns: [
      { id: 'mad', title: 'Enojado', emoji: '😠' },
      { id: 'sad', title: 'Triste', emoji: '😢' },
      { id: 'glad', title: 'Contento', emoji: '😊' }
    ]
  },
  sailboat: {
    id: 'sailboat',
    name: 'Velero',
    description: 'Anclas (bloqueos), Riscos (riesgos), Viento (impulso), Isla (meta)',
    emoji: '⛵',
    color: 'teal',
    columns: [
      { id: 'anchors', title: 'Anclas', emoji: '⚓' },
      { id: 'risks', title: 'Riscos', emoji: '🌊' },
      { id: 'wind', title: 'Viento', emoji: '💨' },
      { id: 'island', title: 'Isla', emoji: '🏝️' }
    ]
  }
};

export const getRetroStyle = (styleId) => RETRO_STYLES[styleId] || RETRO_STYLES.classic;

export const generateColumnsFromStyle = (styleId) => {
  const style = getRetroStyle(styleId);
  return style.columns.map(col => ({
    id: col.id,
    title: col.emoji ? `${col.emoji} ${col.title}` : col.title,
    cards: []
  }));
};
