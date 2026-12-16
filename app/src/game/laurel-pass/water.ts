import type { WaterScene } from '../../components/DefenseWater';

// The two paintings have different waterways. Coordinates refer to board.webp and wide.webp.
const portrait: WaterScene = {
    width: 941,
    height: 1672,
    channels: [
        // The distant river above the aqueduct and through its arches.
        {
            speed: 28,
            banks: [
                [742, 226, 230],
                [788, 217, 243],
                [839, 221, 255],
                [887, 249, 269],
                [941, 260, 288],
            ],
        },
        {
            speed: 24,
            banks: [
                [791, 304, 314],
                [802, 300, 322],
                [810, 310, 327],
            ],
        },
        {
            speed: 24,
            banks: [
                [849, 322, 333],
                [859, 321, 340],
                [866, 332, 349],
            ],
        },
        {
            speed: 24,
            banks: [
                [908, 341, 353],
                [915, 336, 369],
                [926, 350, 375],
            ],
        },
        // Two ledges and the eddy at the foot of the falls.
        {
            vertical: true,
            fall: true,
            speed: 122,
            banks: [
                [616, 9, 20],
                [630, 22, 32],
                [641, 29, 43],
            ],
        },
        {
            speed: 48,
            banks: [
                [2, 650, 658],
                [45, 642, 680],
                [72, 647, 669],
                [93, 665, 670],
            ],
        },
        {
            vertical: true,
            fall: true,
            speed: 170,
            banks: [
                [679, 55, 98],
                [692, 44, 106],
                [719, 59, 118],
                [741, 67, 125],
            ],
        },
        {
            vertical: true,
            speed: 62,
            banks: [
                [735, 68, 135],
                [753, 70, 143],
                [774, 59, 127],
                [796, 49, 90],
            ],
        },
        // Flow before and after the stone bridge.
        {
            vertical: true,
            speed: 55,
            banks: [
                [796, 49, 89],
                [820, 30, 78],
                [842, 10, 69],
                [856, 11, 57],
                [875, 33, 54],
                [904, 53, 65],
                [940, 45, 79],
                [957, 48, 81],
            ],
        },
        {
            vertical: true,
            speed: 52,
            banks: [
                [1027, 74, 89],
                [1052, 79, 107],
                [1091, 59, 104],
                [1110, 39, 109],
                [1149, 10, 119],
                [1171, 48, 124],
                [1194, 73, 143],
                [1231, 86, 151],
                [1270, 105, 143],
            ],
        },
    ],
    pools: [
        [28, 642, 20, 'waterfall'],
        [96, 743, 43, 'waterfall'],
        [87, 1126, 38, 'eddy'],
    ],
};

const wide: WaterScene = {
    width: 1672,
    height: 941,
    channels: [
        {
            speed: 47,
            banks: [
                [192, 764, 771],
                [214, 755, 764],
                [251, 759, 765],
                [269, 766, 770],
            ],
        },
        {
            vertical: true,
            fall: true,
            speed: 184,
            banks: [
                [779, 217, 243],
                [795, 233, 264],
                [825, 246, 277],
                [859, 268, 289],
            ],
        },
        {
            vertical: true,
            fall: true,
            speed: 176,
            banks: [
                [783, 283, 294],
                [793, 286, 303],
                [851, 302, 325],
            ],
        },
        {
            speed: 70,
            banks: [
                [290, 857, 888],
                [344, 865, 913],
                [394, 872, 898],
                [455, 868, 894],
                [510, 874, 893],
                [552, 896, 907],
                [582, 900, 909],
            ],
        },
        {
            speed: 70,
            banks: [
                [673, 910, 922],
                [692, 916, 941],
                [752, 910, 941],
                [793, 891, 941],
                [891, 894, 941],
                [933, 904, 940],
                [964, 928, 941],
                [1038, 931, 941],
                [1093, 928, 932],
            ],
        },
        {
            vertical: true,
            speed: 63,
            banks: [
                [819, 826, 857],
                [840, 797, 879],
                [866, 793, 884],
                [899, 801, 888],
            ],
        },
        // Small cascade at the right and the river winding behind the rocks.
        {
            vertical: true,
            fall: true,
            speed: 114,
            banks: [
                [890, 1151, 1178],
                [905, 1124, 1148],
                [923, 1106, 1124],
            ],
        },
        {
            speed: 60,
            banks: [
                [1149, 881, 898],
                [1198, 877, 890],
                [1226, 886, 893],
                [1237, 890, 895],
            ],
        },
        {
            speed: 60,
            banks: [
                [1299, 882, 892],
                [1334, 881, 899],
                [1361, 878, 905],
                [1380, 877, 895],
                [1398, 874, 877],
            ],
        },
        {
            speed: 60,
            banks: [
                [1457, 868, 873],
                [1480, 867, 874],
                [1510, 861, 880],
                [1541, 868, 876],
            ],
        },
    ],
    pools: [
        [316, 872, 52, 'waterfall'],
        [859, 904, 46, 'eddy'],
        [1117, 921, 15, 'waterfall'],
    ],
};

export const currents = { portrait, wide };
