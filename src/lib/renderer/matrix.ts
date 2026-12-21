export class Matrix {
  static add(m1: number[][], m2: number[][]): number[][] {
    const m1height = m1.length;
    const m1width = m1[0].length;
    const m2height = m2.length;
    const m2width = m2[0].length;

    if (m1width !== m2width || m1height !== m2height) {
      throw new Error('Incompatible matrices');
    }

    return Array(m1height).fill(0).map((_, y) =>
      Array(m1width).fill(0).map((_, x) => m1[y][x] + m2[y][x])
    );
  }

  static subtract(m1: number[][], m2: number[][]): number[][] {
    const m1height = m1.length;
    const m1width = m1[0].length;
    const m2height = m2.length;
    const m2width = m2[0].length;

    if (m1width !== m2width || m1height !== m2height) {
      throw new Error('Incompatible matrices');
    }

    return Array(m1height).fill(0).map((_, y) =>
      Array(m1width).fill(0).map((_, x) => m1[y][x] - m2[y][x])
    );
  }

  static dot(m1: number[][], m2: number[][]): number[][] {
    const m1height = m1.length;
    const m1width = m1[0].length;
    const m2height = m2.length;
    const m2width = m2[0].length;

    if (m1width !== m2height) {
      throw new Error('Incompatible matrices');
    }

    return Array(m1height).fill(0).map((_, y) =>
      Array(m2width).fill(0).map((_, x) => {
        let sum = 0;
        for (let n = 0; n < m1width; n++) {
          sum += m1[y][n] * m2[n][x];
        }
        return sum;
      })
    );
  }

  static scale(m: number[][], factor: number): number[][] {
    return m.map(row => row.map(val => val * factor));
  }

  static transpose(m: number[][]): number[][] {
    if (!m.length) return [];
    return Array(m[0].length).fill(0).map((_, y) =>
      Array(m.length).fill(0).map((_, x) => m[x][y])
    );
  }

  static identity(dimension: number): number[][] {
    return Array(dimension).fill(0).map((_, y) =>
      Array(dimension).fill(0).map((_, x) => x === y ? 1 : 0)
    );
  }
}
