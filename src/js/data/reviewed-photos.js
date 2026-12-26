/* Manually reviewed on 26 Dec 2026: 21 Pexels files (source title, creator
 * and visual), twelve Commons files, and the Lourdes Unsplash source. Country
 * entries identify a representative landmark, never the entire country.
 * Pinned URLs prevent a query/provider change from swapping in a different
 * photo. Commons files and their original licenses live beside the assets.
 */
import { LOCATIONS, normalize } from "./locations.js";
import { REVIEWED_VARIANTS } from "./reviewed-photo-variants.js";
import { PLACE_TEXT_ES } from "./place-text-es.js";
import { PLACE_TEXT_VI } from "./place-text-vi.js";

const PEXELS = {
  12245414: {
    src: "https://images.pexels.com/photos/12245414/pexels-photo-12245414.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/12245414/pexels-photo-12245414.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/12245414/pexels-photo-12245414.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/12245414/pexels-photo-12245414.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Isuru Udesh Mangala",
    link: "https://www.pexels.com/photo/a-low-angle-shot-of-tokyo-tower-12245414/",
    alt: "A breathtaking low angle shot of Tokyo Tower standing proudly against a clear blue sky.",
  },
  13527648: {
    src: "https://images.pexels.com/photos/13527648/pexels-photo-13527648.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/13527648/pexels-photo-13527648.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/13527648/pexels-photo-13527648.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/13527648/pexels-photo-13527648.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Robert Hacker",
    link: "https://www.pexels.com/photo/lake-louise-in-banff-national-park-13527648/",
    alt: "Stunning view of Lake Louise with reflections of snowy mountains in Banff National Park, Canada.",
  },
  14541041: {
    src: "https://images.pexels.com/photos/14541041/pexels-photo-14541041.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/14541041/pexels-photo-14541041.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/14541041/pexels-photo-14541041.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/14541041/pexels-photo-14541041.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Alan Quirván",
    link: "https://www.pexels.com/photo/arches-of-the-notre-dame-basilica-montreal-canada-14541041/",
    alt: "Facade of the Gothic Revival Notre-Dame Basilica in Montreal, showcasing elegant arches and intricate design.",
  },
  14644823: {
    src: "https://images.pexels.com/photos/14644823/pexels-photo-14644823.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/14644823/pexels-photo-14644823.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/14644823/pexels-photo-14644823.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/14644823/pexels-photo-14644823.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "David Montanari",
    link: "https://www.pexels.com/photo/chateau-frontenac-on-hill-in-quebec-canada-14644823/",
    alt: "Iconic Chateau Frontenac with cityscape view in Quebec City, perfect for travel and architecture visuals.",
  },
  1591382: {
    src: "https://images.pexels.com/photos/1591382/pexels-photo-1591382.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/1591382/pexels-photo-1591382.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/1591382/pexels-photo-1591382.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/1591382/pexels-photo-1591382.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Mohamed Almari",
    link: "https://www.pexels.com/photo/golden-gate-bridge-san-francisco-1591382/",
    alt: "Golden Gate Bridge uniquely framed by trees at sunset, San Francisco.",
  },
  17177476: {
    src: "https://images.pexels.com/photos/17177476/pexels-photo-17177476.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/17177476/pexels-photo-17177476.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/17177476/pexels-photo-17177476.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/17177476/pexels-photo-17177476.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Quý Nguyễn",
    link: "https://www.pexels.com/photo/one-pillar-pagoda-in-hanoi-vietnam-17177476/",
    alt: "The historic One Pillar Pagoda in Hanoi surrounded by lush greenery and flags in summer.",
  },
  18576930: {
    src: "https://images.pexels.com/photos/18576930/pexels-photo-18576930.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/18576930/pexels-photo-18576930.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/18576930/pexels-photo-18576930.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/18576930/pexels-photo-18576930.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Nino Keller",
    link: "https://www.pexels.com/photo/brandenburg-gate-in-berlin-germany-18576930/",
    alt: "A classic view of the Brandenburg Gate in Berlin, showcasing neoclassical architecture beneath a cloudy sky.",
  },
  19041695: {
    src: "https://images.pexels.com/photos/19041695/pexels-photo-19041695.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/19041695/pexels-photo-19041695.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/19041695/pexels-photo-19041695.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/19041695/pexels-photo-19041695.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Luke Miller",
    link: "https://www.pexels.com/photo/capilano-suspension-bridge-park-in-vancouver-in-canada-19041695/",
    alt: "People walking on a suspension bridge amidst dense pine trees and mist.",
  },
  19396516: {
    src: "https://images.pexels.com/photos/19396516/pexels-photo-19396516.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/19396516/pexels-photo-19396516.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/19396516/pexels-photo-19396516.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/19396516/pexels-photo-19396516.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Athul Shigo",
    link: "https://www.pexels.com/photo/big-ben-clock-tower-in-london-england-19396516/",
    alt: "Majestic view of Big Ben clock tower against a moody London sky.",
  },
  2064827: {
    src: "https://images.pexels.com/photos/2064827/pexels-photo-2064827.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/2064827/pexels-photo-2064827.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/2064827/pexels-photo-2064827.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/2064827/pexels-photo-2064827.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Davi Pimentel",
    link: "https://www.pexels.com/photo/colosseum-rome-italy-2064827/",
    alt: "Stunning view of the Colosseum in Rome showcasing its ancient architecture and historic grandeur.",
  },
  2434267: {
    src: "https://images.pexels.com/photos/2434267/pexels-photo-2434267.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/2434267/pexels-photo-2434267.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/2434267/pexels-photo-2434267.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/2434267/pexels-photo-2434267.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Tiff Ng",
    link: "https://www.pexels.com/photo/sydney-opera-house-2434267/",
    alt: "Aerial view of Sydney Opera House with boats in the vibrant Sydney Harbour during the day.",
  },
  25430935: {
    src: "https://images.pexels.com/photos/25430935/pexels-photo-25430935.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/25430935/pexels-photo-25430935.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/25430935/pexels-photo-25430935.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/25430935/pexels-photo-25430935.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Jeremy Li",
    link: "https://www.pexels.com/photo/cn-tower-in-skyline-of-toronto-canada-25430935/",
    alt: "Iconic view of the CN Tower in Toronto against a modern urban skyline.",
  },
  29346273: {
    src: "https://images.pexels.com/photos/29346273/pexels-photo-29346273.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/29346273/pexels-photo-29346273.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/29346273/pexels-photo-29346273.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/29346273/pexels-photo-29346273.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Almir reis",
    link: "https://www.pexels.com/photo/vibrant-lifeguard-tower-on-miami-beach-29346273/",
    alt: "Colorful lifeguard tower stands on a sunny Miami Beach, Florida.",
  },
  35545457: {
    src: "https://images.pexels.com/photos/35545457/pexels-photo-35545457.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/35545457/pexels-photo-35545457.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/35545457/pexels-photo-35545457.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/35545457/pexels-photo-35545457.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Julito Elizalde",
    link: "https://www.pexels.com/photo/iconic-welcome-to-las-vegas-sign-with-crowd-35545457/",
    alt: "Visitors gather at the famous Welcome to Las Vegas sign, a must-see landmark in Nevada.",
  },
  356844: {
    src: "https://images.pexels.com/photos/356844/pexels-photo-356844.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/356844/pexels-photo-356844.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/356844/pexels-photo-356844.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/356844/pexels-photo-356844.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Pixabay",
    link: "https://www.pexels.com/photo/statue-of-liberty-new-york-356844/",
    alt: "Iconic Statue of Liberty with a backdrop of a vibrant blue sky, symbolizing freedom and America.",
  },
  36131850: {
    src: "https://images.pexels.com/photos/36131850/pexels-photo-36131850.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/36131850/pexels-photo-36131850.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/36131850/pexels-photo-36131850.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/36131850/pexels-photo-36131850.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Mark Direen",
    link: "https://www.pexels.com/photo/historic-alamo-mission-in-san-antonio-texas-36131850/",
    alt: "Explore the historic Alamo Mission facade in San Antonio, Texas, a symbol of American history and heritage.",
  },
  372462: {
    src: "https://images.pexels.com/photos/372462/pexels-photo-372462.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/372462/pexels-photo-372462.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/372462/pexels-photo-372462.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/372462/pexels-photo-372462.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Pixabay",
    link: "https://www.pexels.com/photo/golden-gate-bridge-san-francisco-california-372462/",
    alt: "Golden Gate Bridge reflecting in the water during sunset in San Francisco. Iconic architectural landmark.",
  },
  374870: {
    src: "https://images.pexels.com/photos/374870/pexels-photo-374870.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/374870/pexels-photo-374870.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/374870/pexels-photo-374870.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/374870/pexels-photo-374870.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Burst",
    link: "https://www.pexels.com/photo/cn-tower-in-toronto-374870/",
    alt: "A breathtaking view of Toronto's skyline featuring the iconic CN Tower at dusk.",
  },
  532826: {
    src: "https://images.pexels.com/photos/532826/pexels-photo-532826.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/532826/pexels-photo-532826.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/532826/pexels-photo-532826.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/532826/pexels-photo-532826.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Pixabay",
    link: "https://www.pexels.com/photo/eiffel-tower-paris-532826/",
    alt: "Stunning daylight shot capturing the Eiffel Tower with clear blue skies in Paris.",
  },
  5688653: {
    src: "https://images.pexels.com/photos/5688653/pexels-photo-5688653.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/5688653/pexels-photo-5688653.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/5688653/pexels-photo-5688653.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/5688653/pexels-photo-5688653.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Rafal Maciejski",
    link: "https://www.pexels.com/photo/hollywood-sign-on-hill-5688653/",
    alt: "Sunlit view of the iconic Hollywood Sign on Mount Lee in Los Angeles, California.",
  },
  976857: {
    src: "https://images.pexels.com/photos/976857/pexels-photo-976857.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
    sizes: {
      medium:
        "https://images.pexels.com/photos/976857/pexels-photo-976857.jpeg?auto=compress&cs=tinysrgb&h=350",
      large:
        "https://images.pexels.com/photos/976857/pexels-photo-976857.jpeg?auto=compress&cs=tinysrgb&h=650&w=940",
      large2x:
        "https://images.pexels.com/photos/976857/pexels-photo-976857.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    photographer: "Josh Sorenson",
    link: "https://www.pexels.com/photo/grand-canyon-976857/",
    alt: "Capture the breathtaking beauty of the Grand Canyon's majestic landscape under dramatic skies.",
  },
};

const COMMONS = {
  paristx: {
    src: "/assets/reviewed-photos/paristx-758.webp",
    source: "wikimedia",
    photographer: "Jeanne Boleyn (talk)",
    link: "https://commons.wikimedia.org/wiki/File:Paris_Texas_Eiffel.jpg",
    alt: "Paris, Texas — Eiffel Tower replica with cowboy hat",
    license: "Public domain",
  },
  parison: {
    src: "/assets/reviewed-photos/parison-960.webp",
    source: "wikimedia",
    photographer: "Balcer",
    link: "https://commons.wikimedia.org/wiki/File:Paris_Ontario_2008_1.JPG",
    alt: "Paris, Ontario — downtown and Grand River",
    license: "Public domain",
  },
  spain: {
    src: "/assets/reviewed-photos/spain-960.webp",
    source: "wikimedia",
    photographer: "Carlos Delgado",
    link: "https://commons.wikimedia.org/wiki/File:Alhambra-atardecer.jpg",
    alt: "Alhambra, Granada",
    license: "CC BY-SA 3.0",
  },
  france: {
    src: "/assets/reviewed-photos/france-960.webp",
    source: "wikimedia",
    photographer: "Christian Ferrer",
    link: "https://commons.wikimedia.org/wiki/File:Landscape_in_Peyriac-de-Mer,_february_2018_(05).jpg",
    alt: "Salt ponds of Peyriac-de-Mer",
    license: "CC BY 4.0",
  },
  vietnam: {
    src: "/assets/reviewed-photos/vietnam-960.webp",
    source: "wikimedia",
    photographer: "Jakub Hałun",
    link: "https://commons.wikimedia.org/wiki/File:Trang_An_Landscape_Complex,_Ninh_Binh_Province,_Vietnam,_20240202_1340_5144.jpg",
    alt: "Tràng An Scenic Landscape Complex",
    license: "CC BY 4.0",
  },
  japan: {
    src: "/assets/reviewed-photos/japan-960.webp",
    source: "wikimedia",
    photographer: "Nagono",
    link: "https://commons.wikimedia.org/wiki/File:Ginkakuji_Temple_View_-_panoramio.jpg",
    alt: "Ginkaku-ji temple, Kyoto",
    license: "CC BY-SA 3.0",
  },
  italy: {
    src: "/assets/reviewed-photos/italy-960.webp",
    source: "wikimedia",
    photographer: "Carlo cattaneo fotografie",
    link: "https://commons.wikimedia.org/wiki/File:I_cipressi_della_Val_D%27Orcia.jpg",
    alt: "Val d’Orcia, Tuscany",
    license: "CC BY-SA 4.0",
  },
  germany: {
    src: "/assets/reviewed-photos/germany-960.webp",
    source: "wikimedia",
    photographer: "Wilfredo Rodríguez (Wilfredor)",
    link: "https://commons.wikimedia.org/wiki/File:Exterior_of_Neuschwanstein_Castle_01.jpg",
    alt: "Neuschwanstein Castle, Bavaria",
    license: "CC0",
  },
  canada: {
    src: "/assets/reviewed-photos/canada-960.webp",
    source: "wikimedia",
    photographer: "Ashish Pithadiya Photography",
    link: "https://commons.wikimedia.org/wiki/File:Moraine_Lake_-_Banff_National_Park_-_Alberta.jpg",
    alt: "Moraine Lake, Canadian Rockies",
    license: "CC BY 4.0",
  },
  usa: {
    src: "/assets/reviewed-photos/usa-960.webp",
    source: "wikimedia",
    photographer: "Ted Wakabayashi",
    link: "https://commons.wikimedia.org/wiki/File:Tunnel_view,_Yosemite.jpg",
    alt: "Yosemite Valley, California",
    license: "Public domain",
  },
  australia: {
    src: "/assets/reviewed-photos/australia-960.webp",
    source: "wikimedia",
    photographer: "Jess miller",
    link: "https://commons.wikimedia.org/wiki/File:The_Twelve_Apostles,_The_Great_Ocean_Road,_Victoria,_Australia.jpg",
    alt: "Twelve Apostles, Great Ocean Road",
    license: "CC BY 4.0",
  },
  uk: {
    src: "/assets/reviewed-photos/uk-960.webp",
    source: "wikimedia",
    photographer: "Paul Stevenson from  Leeds, UK",
    link: "https://commons.wikimedia.org/wiki/File:Lakeside_landscape_-_Flickr_-_Paul_Stevenson.jpg",
    alt: "Buttermere, Lake District",
    license: "CC BY 2.0",
  },
};

const COUNTRY = {
  usa: {
    subject: {
      en: "Yosemite Valley, California",
      fr: "Vallée de Yosemite, Californie",
      es: "Valle de Yosemite, California",
      vi: "Thung lũng Yosemite, California",
    },
  },
  canada: {
    subject: {
      en: "Moraine Lake, Canadian Rockies",
      fr: "Lac Moraine, Rocheuses canadiennes",
      es: "Lago Moraine, Rocosas canadienses",
      vi: "Hồ Moraine, dãy Rocky Canada",
    },
  },
  germany: {
    subject: {
      en: "Neuschwanstein Castle, Bavaria",
      fr: "Château de Neuschwanstein, Bavière",
      es: "Castillo de Neuschwanstein, Baviera",
      vi: "Lâu đài Neuschwanstein, Bayern",
    },
  },
  uk: {
    subject: {
      en: "Buttermere, Lake District",
      fr: "Buttermere, région des Lacs",
      es: "Buttermere, Distrito de los Lagos",
      vi: "Hồ Buttermere, Lake District",
    },
  },
  italy: {
    subject: {
      en: "Val d’Orcia, Tuscany",
      fr: "Val d’Orcia, Toscane",
      es: "Val d’Orcia, Toscana",
      vi: "Thung lũng Val d’Orcia, Tuscany",
    },
  },
  australia: {
    subject: {
      en: "Twelve Apostles, Great Ocean Road",
      fr: "Douze Apôtres, Great Ocean Road",
      es: "Doce Apóstoles, Great Ocean Road",
      vi: "Mười Hai Tông Đồ, Great Ocean Road",
    },
  },
  france: {
    subject: {
      en: "Salt ponds of Peyriac-de-Mer",
      fr: "Salins de Peyriac-de-Mer",
      es: "Salinas de Peyriac-de-Mer",
      vi: "Đầm muối Peyriac-de-Mer",
    },
  },
  vietnam: {
    subject: {
      en: "Tràng An Scenic Landscape Complex",
      fr: "Complexe paysager de Tràng An",
      es: "Complejo paisajístico de Tràng An",
      vi: "Quần thể danh thắng Tràng An",
    },
  },
  japan: {
    subject: {
      en: "Ginkaku-ji temple, Kyoto",
      fr: "Temple Ginkaku-ji, Kyoto",
      es: "Templo Ginkaku-ji, Kioto",
      vi: "Chùa Ginkaku-ji, Kyoto",
    },
  },
  spain: {
    subject: {
      en: "Alhambra, Granada",
      fr: "Alhambra, Grenade",
      es: "Alhambra, Granada",
      vi: "Cung điện Alhambra, Granada",
    },
  },
};

function names(loc) {
  const en = loc?.name?.en;
  return new Set(
    [...Object.values(loc?.name || {}), PLACE_TEXT_ES[en], PLACE_TEXT_VI[en]]
      .filter((name) => typeof name === "string" && name.trim())
      .map(normalize),
  );
}
function sameName(a, b) {
  const an = names(a);
  return [...names(b)].some((name) => an.has(name));
}
function near(a, b) {
  return (
    [a.lat, a.lon, b.lat, b.lon].every(Number.isFinite) &&
    Math.abs(a.lat - b.lat) < 0.08 &&
    Math.abs(a.lon - b.lon) < 0.12
  );
}
/* Do not trust photo fields from a geocoder or imported favorites. The
   matching country, location kind, normalized place name and position are
   independent checks; Paris, France cannot become Paris, Texas/Ontario. */
export function reviewedLocation(loc) {
  if (!loc || typeof loc.cc !== "string") return null;
  const cc = loc.cc.toUpperCase();
  if (loc.kind === "country") {
    return LOCATIONS.find((entry) => entry.kind === "country" && entry.cc === cc) || null;
  }
  return (
    LOCATIONS.find(
      (entry) =>
        entry.kind === loc.kind &&
        entry.cc === cc &&
        sameName(entry, loc) &&
        (entry.kind === "city"
          ? near(entry, loc)
          : entry.id === loc.id ||
            near(entry, loc) ||
            (entry.rc &&
              entry.rc.toUpperCase() ===
                String(loc.regionCode || loc.rc || "")
                  .toUpperCase()
                  .split("-")
                  .at(-1))),
    ) || null
  );
}
function withResponsiveFiles(photo, key) {
  const variants = REVIEWED_VARIANTS[key];
  if (!variants?.length) return { ...photo, reviewed: true };
  const src = (variants.find(({ width }) => width >= 960) || variants.at(-1)).src;
  return { ...photo, src, variants, reviewed: true };
}
function landPhoto(entry) {
  if (entry.id === "lourdes") {
    return withResponsiveFiles(
      {
        ...entry.landmark.photo,
        src: entry.landmark.img,
        alt: "Sanctuary of Our Lady of Lourdes, France",
      },
      "lourdes",
    );
  }
  if (COMMONS[entry.id]) return withResponsiveFiles(COMMONS[entry.id], entry.id);
  const id = entry.landmark?.pexelsId;
  return PEXELS[id] ? withResponsiveFiles(PEXELS[id], `pexels-${id}`) : null;
}
export function reviewedPhotoFor(loc) {
  const entry = reviewedLocation(loc);
  if (!entry) return null;
  if (entry.kind === "country") {
    const ref = COUNTRY[entry.id];
    if (!ref) return null;
    const source = entry;
    const photo = landPhoto(source);
    if (!photo) return null;
    return {
      ...photo,
      representative: true,
      subject: ref.subject,
      areaKind: "country",
    };
  }
  const photo = landPhoto(entry);
  if (!photo) return null;
  if (["state", "province"].includes(entry.kind)) {
    const subject =
      entry.id === "florida"
        ? { en: "Miami Beach", fr: "Miami Beach", es: "Miami Beach", vi: "Bãi biển Miami" }
        : entry.landmark;
    return { ...photo, representative: true, subject, areaKind: "region" };
  }
  return photo;
}
