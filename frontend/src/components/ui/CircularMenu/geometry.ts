export type RadialSectorGeometry = {
  path: string;
  iconX: number;
  iconY: number;
};

const CENTER = 88;
const OUTER_RADIUS = 84;
const INNER_RADIUS = 25;
const SECTOR_COUNT = 5;

const pointOnCircle = (radius: number, angle: number) => ({
  x: CENTER + radius * Math.cos(angle),
  y: CENTER + radius * Math.sin(angle),
});

export const getRadialSectors = (): RadialSectorGeometry[] =>
  Array.from({ length: SECTOR_COUNT }, (_, index) => {
    const middleAngle = -Math.PI / 2 + (index * 2 * Math.PI) / SECTOR_COUNT;
    const halfSector = Math.PI / SECTOR_COUNT;
    const startAngle = middleAngle - halfSector;
    const endAngle = middleAngle + halfSector;
    const outerStart = pointOnCircle(OUTER_RADIUS, startAngle);
    const outerEnd = pointOnCircle(OUTER_RADIUS, endAngle);
    const innerEnd = pointOnCircle(INNER_RADIUS, endAngle);
    const innerStart = pointOnCircle(INNER_RADIUS, startAngle);
    const icon = pointOnCircle(57, middleAngle);

    return {
      path: [
        `M ${outerStart.x} ${outerStart.y}`,
        `A ${OUTER_RADIUS} ${OUTER_RADIUS} 0 0 1 ${outerEnd.x} ${outerEnd.y}`,
        `L ${innerEnd.x} ${innerEnd.y}`,
        `A ${INNER_RADIUS} ${INNER_RADIUS} 0 0 0 ${innerStart.x} ${innerStart.y}`,
        'Z',
      ].join(' '),
      iconX: icon.x,
      iconY: icon.y,
    };
  });
