export const COLORS = [
  '#FF3366', // Pink Red
  '#33FF66', // Neon Green
  '#3366FF', // Bright Blue
  '#FFCC33', // Golden Yellow
  '#FF33FF', // Magenta
  '#33FFFF', // Cyan
  '#FF6633', // Orange
  '#66FF33', // Lime Green
  '#3333FF', // Deep Blue
  '#FFFF33'  // Yellow
];

export function getUniqueColor(index: number): string {
  return COLORS[index % COLORS.length];
}