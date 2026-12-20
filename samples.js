/* Anableps — sample designs (optimized with the app's own engine) */
self.OD_SAMPLES = [
 {
  "id": "dublet",
  "name": "Achromatic doublet",
  "desc": "f = 100 mm, F/5, ±2°, visible. Cemented N-BK7 + N-SF5.",
  "sys": {
   "name": "Achromatic doublet f=100 F/5",
   "ap": {
    "type": "EPD",
    "v": 20
   },
   "fields": {
    "type": "angle",
    "list": [
     {
      "v": 0
     },
     {
      "v": 1.5
     },
     {
      "v": 2
     }
    ]
   },
   "waves": [
    {
     "l": 0.4861,
     "w": 1
    },
    {
     "l": 0.5876,
     "w": 1
    },
    {
     "l": 0.6563,
     "w": 1
    }
   ],
   "prim": 1,
   "surfaces": [
    {
     "r": 0,
     "t": 10000000000,
     "k": 0,
     "mat": ""
    },
    {
     "r": 61.641622,
     "t": 6,
     "mat": "N-BK7",
     "vr": 1,
     "stop": true,
     "k": 0
    },
    {
     "r": -44.22985,
     "t": 2.5,
     "mat": "N-SF5",
     "vr": 1,
     "k": 0
    },
    {
     "r": -128.46013,
     "t": 95.843465,
     "vr": 1,
     "vt": 1,
     "k": 0,
     "mat": ""
    },
    {
     "r": 0,
     "t": 0,
     "k": 0,
     "mat": ""
    }
   ],
   "mats": [],
   "opt": {
    "cons": [
     {
      "t": "EFL",
      "v": 100,
      "w": 1
     }
    ],
    "bounds": {
     "gct": 2,
     "get": 1.5,
     "act": 0.5,
     "aet": 0.3
    }
   }
  }
 },
 {
  "id": "triplet",
  "name": "Cooke triplet",
  "desc": "f = 50 mm, F/4, ±20°, visible. The classic three-element objective.",
  "sys": {
   "name": "Cooke triplet f=50 F/4",
   "ap": {
    "type": "FNO",
    "v": 4
   },
   "fields": {
    "type": "angle",
    "list": [
     {
      "v": 0
     },
     {
      "v": 14
     },
     {
      "v": 20
     }
    ]
   },
   "waves": [
    {
     "l": 0.4861,
     "w": 1
    },
    {
     "l": 0.5876,
     "w": 1
    },
    {
     "l": 0.6563,
     "w": 1
    }
   ],
   "prim": 1,
   "rayAim": true,
   "surfaces": [
    {
     "r": 0,
     "t": 10000000000,
     "k": 0,
     "mat": ""
    },
    {
     "r": 22.803643,
     "t": 3.7521403,
     "mat": "N-SK16",
     "vr": 1,
     "vt": 1,
     "k": 0
    },
    {
     "r": -329.56959,
     "t": 6.5280297,
     "vr": 1,
     "vt": 1,
     "k": 0,
     "mat": ""
    },
    {
     "r": -23.103119,
     "t": 1.4999903,
     "mat": "F2",
     "vr": 1,
     "vt": 1,
     "stop": true,
     "k": 0
    },
    {
     "r": 21.289137,
     "t": 4.6483315,
     "vr": 1,
     "vt": 1,
     "k": 0,
     "mat": ""
    },
    {
     "r": 78.746064,
     "t": 3.7536409,
     "mat": "N-SK16",
     "vr": 1,
     "vt": 1,
     "k": 0
    },
    {
     "r": -19.143059,
     "t": 40.254079,
     "vr": 1,
     "vt": 1,
     "k": 0,
     "mat": ""
    },
    {
     "r": 0,
     "t": 0,
     "k": 0,
     "mat": ""
    }
   ],
   "mats": [],
   "opt": {
    "cons": [
     {
      "t": "EFL",
      "v": 50,
      "w": 1
     }
    ],
    "bounds": {
     "gct": 1.5,
     "get": 1,
     "act": 0.5,
     "aet": 0.3
    }
   }
  }
 },
 {
  "id": "lwir",
  "name": "Thermal LWIR objective",
  "desc": "f = 50 mm, F/1.2, ±7°, 8–12 µm. Ge – ZnSe – Ge, second surface aspheric.",
  "sys": {
   "name": "Thermal LWIR objective f=50 F/1.2",
   "ap": {
    "type": "FNO",
    "v": 1.2
   },
   "fields": {
    "type": "angle",
    "list": [
     {
      "v": 0
     },
     {
      "v": 5
     },
     {
      "v": 7
     }
    ]
   },
   "waves": [
    {
     "l": 8,
     "w": 1
    },
    {
     "l": 10,
     "w": 1
    },
    {
     "l": 12,
     "w": 1
    }
   ],
   "prim": 1,
   "rayAim": true,
   "surfaces": [
    {
     "r": 0,
     "t": 10000000000,
     "k": 0,
     "mat": ""
    },
    {
     "r": 62.353927,
     "t": 8.8461446,
     "mat": "GERMANIUM",
     "vr": 1,
     "vt": 1,
     "stop": true,
     "k": 0
    },
    {
     "r": 72.070086,
     "t": 28.348003,
     "vr": 1,
     "vt": 1,
     "a": [
      7.0970288e-8,
      9.5601637e-12,
      0
     ],
     "va": [
      1,
      1,
      0
     ],
     "k": 0,
     "mat": ""
    },
    {
     "r": -117.07463,
     "t": 6.2619789,
     "mat": "ZNSE",
     "vr": 1,
     "vt": 1,
     "k": 0
    },
    {
     "r": -147.36865,
     "t": 21.571432,
     "vr": 1,
     "vt": 1,
     "k": 0,
     "mat": ""
    },
    {
     "r": 40.410955,
     "t": 14.18265,
     "mat": "GERMANIUM",
     "vr": 1,
     "vt": 1,
     "k": 0
    },
    {
     "r": 42.492618,
     "t": 11.99999,
     "vr": 1,
     "vt": 1,
     "k": 0,
     "mat": ""
    },
    {
     "r": 0,
     "t": 0,
     "k": 0,
     "mat": ""
    }
   ],
   "mats": [],
   "opt": {
    "cons": [
     {
      "t": "EFL",
      "v": 50,
      "w": 1
     },
     {
      "t": "BFL",
      "v": 12,
      "w": 1
     }
    ],
    "bounds": {
     "gct": 2,
     "get": 1,
     "act": 0.5,
     "aet": 0.5
    }
   }
  }
 },
 {
  "id": "rc",
  "name": "Ritchey–Chrétien telescope",
  "desc": "f = 1000 mm, F/8, ±0.3°, two hyperbolic mirrors.",
  "sys": {
   "name": "Ritchey–Chrétien telescope f=1000 F/8",
   "ap": {
    "type": "EPD",
    "v": 125
   },
   "fields": {
    "type": "angle",
    "list": [
     {
      "v": 0
     },
     {
      "v": 0.2
     },
     {
      "v": 0.3
     }
    ]
   },
   "waves": [
    {
     "l": 0.55,
     "w": 1
    }
   ],
   "prim": 0,
   "surfaces": [
    {
     "r": 0,
     "t": 10000000000,
     "k": 0,
     "mat": ""
    },
    {
     "r": -500,
     "t": -170,
     "mat": "MIRROR",
     "k": -1.0563971,
     "vk": 1,
     "stop": true
    },
    {
     "r": -213.33333,
     "t": 319.92649,
     "mat": "MIRROR",
     "k": -3.1961201,
     "vr": 1,
     "vk": 1,
     "vt": 1
    },
    {
     "r": 0,
     "t": 0,
     "k": 0,
     "mat": ""
    }
   ],
   "mats": [],
   "opt": {
    "cons": [
     {
      "t": "EFL",
      "v": 1000,
      "w": 1
     },
     {
      "t": "BFL",
      "v": 80,
      "w": 1
     }
    ],
    "bounds": {
     "on": false
    }
   }
  }
 },
 {
  "id": "zoom",
  "name": "Two-group zoom (3 positions)",
  "desc": "f = 12 / 17 / 24 mm, F/4, 6 mm image diagonal. Negative front group + positive triplet, multi-configuration.",
  "sys": {
   "name": "Two-group zoom f=12–24 F/4",
   "ap": {
    "type": "FNO",
    "v": 4
   },
   "fields": {
    "type": "angle",
    "list": [
     {
      "v": 0
     },
     {
      "v": 9.8
     },
     {
      "v": 14
     }
    ]
   },
   "waves": [
    {
     "l": 0.4861,
     "w": 1
    },
    {
     "l": 0.5876,
     "w": 1
    },
    {
     "l": 0.6563,
     "w": 1
    }
   ],
   "prim": 1,
   "rayAim": true,
   "surfaces": [
    {
     "r": 0,
     "t": 10000000000,
     "k": 0,
     "mat": ""
    },
    {
     "r": 62.179895,
     "t": 1.2,
     "mat": "N-LAK9",
     "vr": 1,
     "k": 0
    },
    {
     "r": 10.704613,
     "t": 2.4844041,
     "vr": 1,
     "vt": 1,
     "k": 0,
     "mat": ""
    },
    {
     "r": 13.505042,
     "t": 1.8799198,
     "mat": "N-SF5",
     "vr": 1,
     "vt": 1,
     "k": 0
    },
    {
     "r": 35.07313,
     "t": 4.3077611,
     "vr": 1,
     "k": 0,
     "mat": ""
    },
    {
     "r": 22.934908,
     "t": 2.9150792,
     "mat": "N-SK16",
     "vr": 1,
     "vt": 1,
     "k": 0
    },
    {
     "r": -23.164635,
     "t": 0.46500675,
     "vr": 1,
     "vt": 1,
     "k": 0,
     "mat": ""
    },
    {
     "r": -23.4554,
     "t": 0.99891818,
     "mat": "N-SF5",
     "vr": 1,
     "vt": 1,
     "stop": true,
     "k": 0
    },
    {
     "r": 23.63906,
     "t": 0.70328028,
     "vr": 1,
     "vt": 1,
     "k": 0,
     "mat": ""
    },
    {
     "r": 22.959493,
     "t": 2.3425582,
     "mat": "N-SK16",
     "vr": 1,
     "vt": 1,
     "k": 0
    },
    {
     "r": -23.111784,
     "t": 30,
     "vr": 1,
     "ts": "",
     "k": 0,
     "mat": ""
    },
    {
     "r": 0,
     "t": 0,
     "k": 0,
     "mat": ""
    }
   ],
   "mats": [],
   "mc": {
    "surfs": [
     4,
     10
    ],
    "active": 0,
    "cfgs": [
     {
      "name": "Wide 12 mm",
      "t": [
       51.032614,
       22.510403
      ],
      "vt": [
       1,
       1
      ],
      "fmax": 14
     },
     {
      "name": "Mid 17 mm",
      "t": [
       23.436937,
       24.102204
      ],
      "vt": [
       1,
       1
      ],
      "fmax": 10
     },
     {
      "name": "Tele 24 mm",
      "t": [
       4.1214085,
       26.47024
      ],
      "vt": [
       1,
       1
      ],
      "fmax": 7.1
     }
    ]
   },
   "opt": {
    "cons": [
     {
      "t": "EFL",
      "v": 12,
      "cfg": 0,
      "w": 1
     },
     {
      "t": "EFL",
      "v": 17,
      "cfg": 1,
      "w": 1
     },
     {
      "t": "EFL",
      "v": 24,
      "cfg": 2,
      "w": 1
     }
    ],
    "bounds": {
     "gct": 1,
     "get": 0.6,
     "act": 0.3,
     "aet": 0.2
    }
   }
  }
 },
{
 "id": "hybrid",
 "name": "Hybrid achromat (refractive + diffractive)",
 "desc": "f = 100 mm, F/4, ±3°, visible. One N-BK7 lens with a Binary 2 diffractive surface on the back that corrects the color.",
 "sys": {
  "name": "Hybrid achromat f=100 F/4",
  "ap": {
   "type": "FNO",
   "v": 4
  },
  "fields": {
   "type": "angle",
   "list": [
    {
     "v": 0,
     "w": 1
    },
    {
     "v": 2.1,
     "w": 1
    },
    {
     "v": 3,
     "w": 1
    }
   ]
  },
  "waves": [
   {
    "l": 0.4861,
    "w": 1
   },
   {
    "l": 0.5876,
    "w": 1
   },
   {
    "l": 0.6563,
    "w": 1
   }
  ],
  "prim": 1,
  "rayAim": false,
  "surfaces": [
   {
    "r": 0,
    "t": 10000000000,
    "k": 0,
    "mat": ""
   },
   {
    "r": 57.361337,
    "t": 5,
    "mat": "N-BK7",
    "stop": true,
    "vr": 1,
    "k": 0
   },
   {
    "r": -1477.9585,
    "t": 95,
    "mat": "",
    "ts": "f",
    "vr": 1,
    "vd": [
     1,
     1
    ],
    "dif": {
     "m": 1,
     "R": 12.5,
     "p": [
      -560.64849,
      86.142082
     ]
    },
    "k": 0
   },
   {
    "r": 0,
    "t": 0,
    "k": 0,
    "mat": ""
   }
  ],
  "opt": {
   "cons": [
    {
     "t": "EFL",
     "v": 100,
     "w": 1
    }
   ],
   "bounds": {
    "gct": 2,
    "get": 1,
    "act": 0.5,
    "aet": 0
   }
  },
  "mats": []
 }
},
{
 "id": "expander",
 "name": "Galilean beam expander 5× (afocal)",
 "desc": "HeNe 632.8 nm, 3 mm in → 15 mm out. Afocal image space: spots in µrad, MTF in cycles/mrad. Plano-concave + plano-convex N-BK7 lens; a conic on the last surface makes it diffraction limited.",
 "sys": {
  "name": "Galilean beam expander 5×",
  "afocal": true,
  "ap": {
   "type": "EPD",
   "v": 3
  },
  "fields": {
   "type": "angle",
   "list": [
    {
     "v": 0,
     "w": 1
    },
    {
     "v": 0.07,
     "w": 1
    },
    {
     "v": 0.1,
     "w": 1
    }
   ]
  },
  "waves": [
   {
    "l": 0.6328,
    "w": 1
   }
  ],
  "prim": 0,
  "surfaces": [
   {
    "r": 0,
    "t": 10000000000,
    "k": 0,
    "mat": ""
   },
   {
    "r": -10.336426,
    "t": 2,
    "mat": "N-BK7",
    "stop": true,
    "vr": 1,
    "k": 0
   },
   {
    "r": 0,
    "t": 74.985474,
    "vt": 1,
    "k": 0,
    "mat": ""
   },
   {
    "r": 0,
    "t": 6,
    "mat": "N-BK7",
    "k": 0
   },
   {
    "r": -51.68,
    "t": 30,
    "vk": 1,
    "k": -0.46264509,
    "mat": ""
   },
   {
    "r": 0,
    "t": 0,
    "k": 0,
    "mat": ""
   }
  ],
  "opt": {
   "cons": [
    {
     "t": "AMAG",
     "v": 0.2,
     "w": 10
    }
   ],
   "bounds": {
    "gct": 2,
    "get": 1,
    "act": 0.5,
    "aet": 0
   }
  },
  "mats": []
 }
}
];
