/* =========================================================
   DATA
   Everything the deck knows about lives here. Adding a tape is
   one object; nothing else in the codebase needs to change.
   ========================================================= */

window.NST = window.NST || {};

/* ---------------------------------------------------------
   TAPES

   Songs come from YouTube, the same way the original does, so
   the licensing stays with YouTube and no audio is hosted here.

   `videoIds` is an explicit ordered list, which is better than a
   playlist id: the deck can show a real tracklist and jump
   straight to a song instead of only stepping blindly.

   Every id below was checked twice before shipping: once that the
   video exists, and once that `playableInEmbed` is true. Videos
   with embedding disabled return 200 from a normal page load but
   refuse to play in an iframe, which is the usual reason a tape
   looks loaded and then does nothing.

   `scene` is a background video in media/. Leave it empty and the
   procedural room stands in, tinted with this tape's palette.
   --------------------------------------------------------- */
NST.TAPES = [
  {
    id:"salon",
    name:"Salon Mix",
    tag:"सलून मिक्स",
    brand:"CHROME 90",
    side:"SIDE A",
    shell:"#c2603a", label:"#f0e0c2", ink:"#4a2318",
    tint:"#c2603a", tint2:"#7a3a1e",
    scene:"media/salon.mp4",
    saavn:{
      label:"Salon Mix",
      /* Exact song ids, not search strings: a query will happily
         return a Jhankar remix, a lo-fi cover or a dialogue reel
         instead of the original. Ids never drift. */
      songIds:[
        "Qd5U8Qwo",    /* Tum To Thehre Pardesi — Altaf Raja (14:34) */
        "TC5PSqsJ",    /* Chura Ke Dil Mera — Kumar Sanu, Alka Yagnik (7:48) */
        "9Cju9Dqv",    /* Mujhse Mohabbat Ka — Kumar Sanu, Alka Yagnik (5:11) */
        "ekoikZNB",    /* Tumsa Koi Pyaara — Kumar Sanu, Alka Yagnik (5:42) */
        "vN2sl1IN"     /* Ek Ajnabee Haseena Se — Kishore Kumar (4:27) */
      ]
    },
    youtube:{
      label:"Salon Mix",
      videoIds:[
        "3uTzfhqdcn8",              /* Tum To Thehre Pardesi (official) — Altaf Raja */
        "gwqMq_4ZEP0"               /* Altaf Raja romantic songs */
      ]
    },
    tracks:[]
  },
  {
    id:"highway",
    name:"Highway Tape",
    tag:"हाईवे टेप",
    brand:"NORMAL 60",
    side:"SIDE B",
    shell:"#2f8fa0", label:"#e9f6f8", ink:"#0d3b45",
    tint:"#2f8fa0", tint2:"#1c5a68",
    scene:"media/highway.mp4",
    saavn:{
      label:"Highway Tape",
      /* Exact song ids, not search strings: a query will happily
         return a Jhankar remix, a lo-fi cover or a dialogue reel
         instead of the original. Ids never drift. */
      songIds:[
        "ZUKuoGM3",    /* Bahut Jatate Ho Pyar — Alka Yagnik, Mohammed Aziz (7:11) */
        "UCUhPykA",    /* Kitaben Bahut Si — Asha Bhosle, Vinod Rathod (6:31) */
        "S_DFz-Fc",    /* Tera Naam Liya — Anuradha Paudwal, Manhar Udhas (5:58) */
        "Vl5LkKCX",    /* Aaye Ho Meri Zindagi Mein — Udit Narayan (6:02) */
        "ypgKXiOq"     /* Aawara Hawa Ka Jhonka Hoon — Altaf Raja (12:57) */
      ]
    },
    youtube:{
      label:"Highway Tape",
      videoIds:[
        "P7P2zqzEYRY",              /* Bahut Jatate Ho Chah Humse (with lyrics) */
        "i8kO5dAx5dE"               /* Aadmi Khilona Hai — HD video song */
      ]
    },
    tracks:[]
  },
  {
    id:"tanhai",
    name:"Tanhai Mode",
    tag:"तन्हाई मोड",
    brand:"ELEGANT ECHOES",
    side:"SIDE A",
    shell:"#8c7a9c", label:"#efe6f3", ink:"#3a2b45",
    tint:"#6f5a86", tint2:"#2d2340",
    scene:"media/tanhai.mp4",
    saavn:{
      label:"Tanhai Mode",
      /* Exact song ids, not search strings: a query will happily
         return a Jhankar remix, a lo-fi cover or a dialogue reel
         instead of the original. Ids never drift. */
      songIds:[
        "XBsEDHjv",    /* Pal Pal Dil Ke Paas — Kishore Kumar (5:27) */
        "vN2sl1IN",    /* Ek Ajnabee Haseena Se — Kishore Kumar (4:27) */
        "okYzDpZO",    /* Likhe Jo Khat Tujhe — Mohammed Rafi (4:33) */
        "iz4x2S8S",    /* Chhu Kar Mere Man Ko — Kishore Kumar (4:16) */
        "CPg5xoka"     /* Lag Ja Gale Se Phir — Lata Mangeshkar (4:17) */
      ]
    },
    youtube:{
      label:"Tanhai Mode",
      videoIds:[
        "QwLQ4_gkvsE",              /* Pal Pal Dil Ke Paas — Kishore Kumar, Blackmail (Universal) */
        "3LZAUjeIwcI"               /* same song, UMusicIndiaVEVO */
      ]
    },
    tracks:[]
  },
  {
    id:"barsaat",
    name:"Barsaat Reel",
    tag:"बरसात रील",
    brand:"SUPER FERRO",
    side:"SIDE A",
    shell:"#3f6f5a", label:"#e4f2ea", ink:"#12352a",
    tint:"#3f6f5a", tint2:"#1e4034",
    scene:"media/barsaat.mp4",
    saavn:{
      label:"Barsaat Reel",
      /* Exact song ids, not search strings: a query will happily
         return a Jhankar remix, a lo-fi cover or a dialogue reel
         instead of the original. Ids never drift. */
      songIds:[
        "_083JRHa",    /* Bheegi Bheegi Raaton Mein — Lata, Kishore (3:54) */
        "xaCgXk1K",    /* Aya Sawan Jhoom Ke — Lata, Mohammed Rafi (6:54) */
        "JoMN84Xi",    /* Ek Ladki Bheegi Bhagi Si — Kishore Kumar (3:56) */
        "7QOtjmhF",    /* Pyar Hua Iqrar Hua — Manna Dey, Lata (4:20) */
        "xFUv4xGm"     /* Sawan Ka Mahina — Lata, Mukesh (5:29) */
      ]
    },
    youtube:{
      label:"Barsaat Reel",
      videoIds:[
        "NkgLsX1Yeec",              /* Bheegi Bheegi Raaton Mein — Ajnabee */
        "bXUWETWgi4A"               /* Original LP recording */
      ]
    },
    tracks:[]
  },
  {
    id:"safar",
    name:"Safar Tape",
    tag:"सफ़र टेप",
    brand:"CHROME 90",
    side:"SIDE B",
    shell:"#d8b04a", label:"#fbf3d8", ink:"#4a3510",
    tint:"#c39a34", tint2:"#6b4a12",
    scene:"media/safar.mp4",
    saavn:{
      label:"Safar Tape",
      /* Exact song ids, not search strings: a query will happily
         return a Jhankar remix, a lo-fi cover or a dialogue reel
         instead of the original. Ids never drift. */
      songIds:[
        "XG7gPTCq",    /* Itna Na Mujhse Tu Pyar Badha — Talat Mahmood, Lata (3:55) */
        "HAhzpmwM",    /* Mere Sapnon Ki Rani — Kishore Kumar (5:00) */
        "vmWsEhRI",    /* O Mere Dil Ke Chain — Kishore Kumar (4:37) */
        "RqOcOcBC",    /* Yeh Sham Mastani — Kishore Kumar (4:37) */
        "8lRv2ZXL"     /* Chala Jata Hoon — Kishore Kumar (4:30) */
      ]
    },
    youtube:{
      label:"Safar Tape",
      videoIds:[
        "iZUcBGRoLqo",              /* Itna Na Mujhse Tu Pyaar Badha — Chhaya */
        "WP93RfWUbhc"               /* Salil Chowdhury classics version */
      ]
    },
    tracks:[]
  }
];

/* ---------------------------------------------------------
   RADIO
   Fully synthesised, so the deck is playable even before a tape
   loads. Two bands, matching the printed scale on the front.
   --------------------------------------------------------- */
NST.BANDS = {
  FM:{ a:88,  b:108,  unit:"MHz", step:0.1  },
  SW:{ a:5.9, b:18.0, unit:"MHz", step:0.05 }
};

NST.STATIONS = [
  { band:"FM", freq:91.1,  name:"Vividh Bharati",
    wave:"triangle", tempo:520, notes:[62,65,67,69,67,65,62,60,62,null] },
  { band:"FM", freq:93.5,  name:"Geetmala",
    wave:"sine", tempo:440, notes:[67,69,71,72,71,69,67,64,65,67,null] },
  { band:"FM", freq:98.3,  name:"Radio Mirchi",
    wave:"square", tempo:300, notes:[60,63,65,63,60,58,60,null] },
  { band:"FM", freq:102.6, name:"Shaam ki Ghazal",
    wave:"sine", tempo:640, notes:[57,60,62,63,62,60,57,55,57,null,null] },
  { band:"SW", freq:7.24,  name:"Akashvani Delhi",
    wave:"triangle", tempo:560, notes:[55,58,60,62,60,58,55,53,55,null] },
  { band:"SW", freq:9.55,  name:"Cricket Commentary",
    wave:"sawtooth", tempo:380, notes:[64,64,66,64,62,64,null] },
  { band:"SW", freq:11.85, name:"Border Signal",
    wave:"triangle", tempo:700, notes:[59,62,64,66,64,62,59,null] },
  { band:"SW", freq:15.1,  name:"Shortwave Drift",
    wave:"sine", tempo:820, notes:[50,53,55,57,55,53,50,null,null] }
];

/* How near a station you must tune before it locks, per band. */
NST.LOCK = { FM:0.35, SW:0.09 };

/* ---------------------------------------------------------
   DEFAULT ROOM
   A placeholder loop: warm lamplight drifting behind grain. It is
   generated, not filmed, and is only here so a tape with no `scene`
   of its own still has a moving room instead of a flat gradient.
   Replace it, or set `scene` per tape, and this is never used.
   --------------------------------------------------------- */
NST.DEFAULT_SCENE = "media/room-default.mp4";
