import * as T from 'three'
export const palette =
  '000000 88b944 68a342 a4c145 91604a 754c42 655769 827484 8e7985 e4b870 159ab5 2ebfbd 75dcd2 5c3236 104139 125b4b 157553 9f3334 de5630 f29921 ffe34c e5d4bb ccb7a8 a08b88 192843 244b81 235584 4d90bb ffc860 81213c d13340 ffda70 3c293c 46506a 866bb1 f4f4ff ea889a ffeceb 618740 2c8a86 5fa544 b99468 39384e 86edff effcff 389958 ff5b10 332342 d74cfa 46fbfe ffffff'
    .split(' ')
    .map((c) => new T.Color('#' + c))
