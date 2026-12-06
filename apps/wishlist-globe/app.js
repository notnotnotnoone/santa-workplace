/* apps/wishlist-globe/app.js — North Pole Wishlist Globe (classic script, offline-safe) */
(function () {
  'use strict';

  var GLOBE_RADIUS = 1.85;
  var NORTH_POLE = { lat: 89.4, lon: 0 };

  /* Detailed continent & island polygons [lon, lat] for crisp, realistic dotted Earth */
  var LAND_POLYGONS = [
    /* North America (Alaska, Canada, USA, Baja, Florida, Gulf, Mexico, Central America) */
    [[-168,65],[-164,68],[-156,71],[-141,70],[-130,70],[-124,69],[-110,68],[-96,68],[-84,66],[-82,63],[-92,62],[-94,58],[-88,55],[-80,52],[-78,56],[-78,61],[-71,61],[-64,59],[-56,52],[-60,46],[-64,45],[-67,44],[-70,42],[-74,40],[-75,36],[-79,33],[-81,30],[-80,25],[-81.5,25],[-82.5,28],[-84,30],[-89,29],[-94,29.5],[-97,26],[-97.5,22],[-96,19],[-92,18.5],[-90,21],[-87,21.5],[-88,18],[-88.5,15.5],[-84,15],[-83,10],[-79,9],[-77,8],[-80,8.5],[-83,9],[-86,11],[-90,13.5],[-94,16],[-99,16.5],[-104,19],[-106,23],[-110,27],[-113,31],[-114.5,31],[-112,26],[-110,23],[-111,23],[-114,28],[-117,32.5],[-120.5,34.5],[-122.5,38],[-124.5,42],[-124.5,48],[-127,51],[-131,55],[-136,58],[-141,60],[-148,60.5],[-152,58],[-158,56],[-163,55],[-166,59],[-162,60],[-166,62]],
    /* Baffin Island */
    [[-84,72],[-76,73],[-68,70],[-62,66],[-66,62],[-72,63],[-76,66],[-82,69]],
    /* Victoria Island */
    [[-118,72],[-108,73],[-102,70],[-105,68.5],[-115,69],[-118,70.5]],
    /* Newfoundland */
    [[-59,47.5],[-55,51.5],[-52.5,47.5],[-55.5,46.5]],
    /* Vancouver Island */
    [[-128.5,50.8],[-125.5,50],[-123.5,48.4],[-125.5,48.8],[-127.8,50]],
    /* Greenland */
    [[-52,60],[-43,60],[-37,65],[-24,70],[-18,77],[-24,82],[-42,83.5],[-58,81],[-72,77],[-60,72],[-54,66]],
    /* Cuba */
    [[-85,22],[-81,23.2],[-75.5,20.5],[-74.2,20.1],[-77.5,19.8],[-81.5,21.5],[-84.5,21.8]],
    /* Hispaniola */
    [[-74.4,18.4],[-72,20],[-68.4,18.5],[-70.5,17.8],[-73.8,18]],
    /* Jamaica */
    [[-78.4,18.3],[-76.2,18.2],[-76.4,17.8],[-78.2,18]],
    /* Puerto Rico */
    [[-67.3,18.4],[-65.6,18.4],[-65.7,18],[-67.2,18]],
    /* Bahamas */
    [[-78.8,26.6],[-77,26.5],[-74,22],[-75.5,22],[-78,25]],
    /* Hawaii */
    [[-160,22],[-155,19],[-154.8,19.8],[-159.5,22.2]],
    /* Iceland */
    [[-24.2,64.2],[-22,66],[-15,66.2],[-13.5,64.8],[-18,63.4],[-23.5,63.9]],
    /* South America */
    [[-79,9],[-75.5,11],[-71,12],[-66,10.5],[-61,10],[-54,5.5],[-50,1],[-44,-2.5],[-38,-4],[-34.8,-7],[-35.5,-10],[-39,-14],[-40,-21],[-44,-23],[-48,-26],[-50,-30],[-53.5,-34],[-58,-38],[-63,-40],[-65,-45],[-67,-50],[-68,-55],[-72,-54],[-74,-47],[-73,-40],[-71.5,-33],[-70.5,-22],[-71,-18],[-76,-14],[-81,-5],[-80,1],[-78,5]],
    /* Falkland Islands */
    [[-61,-51.2],[-57.8,-51.4],[-58.2,-52.2],[-61,-52.1]],
    /* Great Britain */
    [[-5.5,50],[-5,52],[-4.5,54],[-5.5,56],[-5,58.6],[-2,58.5],[-2,56],[1.7,52.6],[1.4,51.1],[-2,50.5]],
    /* Ireland */
    [[-10.4,51.8],[-9.8,54.3],[-6,55.2],[-5.8,52.2],[-8.5,51.5]],
    /* Scandinavia */
    [[5,59],[8,58],[11,57.5],[12.5,55.5],[16,56],[18.5,59.5],[19.5,63],[21.5,65.5],[25,66],[29,70.5],[23,70.5],[16,68.5],[11,64.5],[6,62]],
    /* Europe (mainland with Iberia, France, Italy boot, Greece, Balkans) */
    [[-9.5,37],[-9,43],[-2,43.4],[-4.5,48.3],[1.5,51],[5,53.3],[8.5,54],[10,55],[14,54],[20,54.8],[24,57],[28,60],[36,60],[42,56],[44,48],[39,45],[34,45],[30,46],[28,41.5],[24,38],[22,36.5],[20,39.5],[18,41.5],[15,44.5],[13.5,45.5],[15,41.5],[18,40],[16,38],[14,40.5],[12,42],[9,44.4],[5,43.3],[3,42.3],[0,39],[-2,36.8],[-5.5,36]],
    /* Sicily, Sardinia, Corsica, Crete */
    [[12.4,37.8],[15.6,38.2],[15.1,36.7],[12.8,37.2]],
    [[8.2,40.9],[9.8,41.1],[9.6,39],[8.3,39.1]],
    [[8.6,42.9],[9.5,42.8],[9.4,41.4],[8.6,41.6]],
    [[23.5,35.6],[26.3,35.3],[26,35],[23.6,35.1]],
    /* Africa */
    [[-17.2,14.8],[-16,20],[-13,27],[-9,32],[-5.5,35.8],[3,36.8],[10.5,37.2],[11.5,33],[16,31],[20,32.5],[25,31.5],[32.5,31.2],[35,26],[38,20],[43,12.5],[51.2,11.8],[49,5],[41,-2],[40,-10],[36,-18],[33,-26],[28,-33],[20,-34.8],[17.5,-32],[14.5,-24],[12,-16],[12.5,-6],[9,3],[4,6],[-4,5],[-11,6.5],[-15.5,11]],
    /* Madagascar */
    [[43.5,-25.3],[47,-25],[50.3,-15.5],[49.3,-12],[46.2,-15.8],[44,-20]],
    /* Arabia & Middle East */
    [[34.5,31],[36,28],[40,21],[43.5,12.7],[48,14],[54,17],[59.8,22.5],[56.3,26.2],[51,26],[48.5,30],[45,32],[42,37],[36,37]],
    /* Asia (Russia, Turkey, Iran, India, SE Asia, China, Korea, Kamchatka) */
    [[26.5,40],[35,42],[41,41.5],[48,40],[50,45],[47,48],[41,55],[42,65],[50,68],[62,70],[72,73],[88,74],[105,77],[124,73],[142,72],[162,70],[178,66.5],[172,61],[162,59],[160,52],[156,51],[154,57],[142,55],[138,46],[131,42.5],[129,35.2],[126.5,35],[126,38],[124,40],[121,39],[118,38.5],[122.5,37],[120,34],[122,31],[120.5,27],[117,23.5],[113,22],[108.5,21],[109.2,13],[105,9],[102,12],[100.5,13.5],[101.5,8],[103.8,1.3],[101,3],[98.5,8],[98,16],[94,16],[92,22],[88,21.5],[84,19],[80.2,13],[77.5,8],[74.5,14],[72.5,20],[68.5,23.5],[66.5,25],[60,25.2],[56.5,27],[50,30],[45,35],[42,37.5],[36,36.8],[27,37]],
    /* Sri Lanka */
    [[79.8,9.6],[81.8,7.8],[80.6,6],[79.7,7.5]],
    /* Taiwan */
    [[120.8,25.3],[122,25],[121.2,22],[120.1,23]],
    /* Japan (Hokkaido, Honshu, Kyushu) */
    [[140,41.5],[142,45.4],[145.5,43.3],[141.5,41.8]],
    [[131,34],[135,34.5],[139.8,35.2],[141,38],[141.4,41.2],[140,41],[138.5,37.5],[135.5,35.6],[131.5,34.8]],
    [[129.8,33.5],[131.8,33.2],[131,31],[129.6,31.8]],
    /* Philippines (Luzon, Mindanao) */
    [[120,18.4],[122.4,18.2],[123.5,13.5],[120.5,13.8],[119.8,16]],
    [[122,7],[126.4,9.5],[126,6],[122.5,6.5]],
    /* Sumatra, Java, Borneo, Sulawesi */
    [[95.3,5.5],[99.5,3.5],[105.8,-5.8],[103,-5],[97,1]],
    [[105.5,-6],[114.5,-8.5],[114,-7.5],[106,-5.8]],
    [[109,1.5],[117,6.8],[118.8,1],[116,-3.5],[110.5,-3]],
    [[119,-5],[121,1],[125,1.5],[122.5,-4.5]],
    /* New Guinea */
    [[131,-1.5],[141,-2.5],[150.5,-10.2],[145,-9],[137,-5.5],[132,-3.5]],
    /* Australia */
    [[114,-22],[122,-17.5],[130,-12],[136.5,-12],[137,-15.5],[141,-16],[142.5,-10.8],[146,-17],[153.5,-26],[151,-34],[149,-37.5],[144,-38.5],[138,-35.5],[135,-34],[129,-31.8],[122,-34],[115,-34.2],[113.5,-26]],
    /* Tasmania */
    [[144.8,-40.8],[148.3,-41.1],[147.2,-43.5],[145.2,-42.5]],
    /* New Zealand (North & South Islands) */
    [[173,-34.5],[178.4,-37.7],[175.3,-41.4],[173.8,-39.2]],
    [[172.8,-40.8],[174.1,-41.8],[170.5,-46.2],[166.6,-46],[170.4,-43]],
    /* Antarctica */
    [[-180,-72],[-130,-74],[-90,-72],[-62,-64],[-56,-65],[-40,-74],[0,-70],[45,-68],[90,-66.5],[135,-66.5],[170,-72],[180,-72],[180,-89],[-180,-89]]
  ];

  /* Subtle country border polylines [lon, lat] so USA/Mexico/Canada/Europe/Asia/Africa read clearly */
  var COUNTRY_BORDERS = [
    /* USA - Canada */
    [[-123,49],[-95.2,49],[-89,48],[-84,46.5],[-82.5,42.5],[-79,43],[-75,45],[-71.5,45],[-67,47.2],[-67,45]],
    /* Alaska - Canada */
    [[-141,69.6],[-141,60.3],[-135,59],[-130,55]],
    /* USA - Mexico (distinct Rio Grande + SW border) */
    [[-117.1,32.5],[-114.7,32.7],[-111,31.3],[-108.2,31.3],[-106.5,31.8],[-104.5,29.5],[-103,29],[-101,29.8],[-99.5,27.5],[-97.2,25.9]],
    /* Mexico - Guatemala */
    [[-92.2,14.6],[-91,17.8],[-89.2,17.8]],
    /* Brazil - Peru / Colombia / Argentina */
    [[-70,1],[-73.8,-7.5],[-69,-11],[-60,-14],[-58,-20],[-54,-25.5],[-57.5,-30.2],[-53.5,-33.7]],
    /* Argentina - Chile */
    [[-67,-22],[-70,-33],[-72,-42],[-73,-52]],
    /* France - Spain */
    [[-1.8,43.3],[3.1,42.4]],
    /* France - Germany / Italy */
    [[4.2,50],[8.2,49],[7.5,47.5],[6.8,45.8],[7.5,43.8]],
    /* Germany - Poland */
    [[14.2,53.8],[14.8,51]],
    /* Russia - China / Mongolia / Kazakhstan */
    [[46,48],[55,51],[70,54],[85,50],[96,50],[116,49.8],[125,53],[135,48],[131,42.5]],
    /* India - China / Pakistan */
    [[68.5,23.5],[71,27],[74.5,32],[78,34],[81,30],[88.5,27.5],[96,28.5]],
    /* Egypt - Libya / Sudan */
    [[25,31.5],[25,22],[36.8,22]],
    /* South Africa northern border */
    [[16.5,-28.5],[20,-28],[22,-25.5],[27,-24],[31.5,-22.4],[32.8,-26.8]]
  ];

  /* Tier 1 (32 major global hubs, always visible) + Tier 2 (72 regional lights revealed when zooming in!) */
  var CITIES = [
    /* North America */
    { id: 'vancouver', city: 'Vancouver', country: 'Canada', region: 'na', lat: 49.28, lon: -123.12, tier: 1 },
    { id: 'seattle', city: 'Seattle', country: 'United States', region: 'na', lat: 47.61, lon: -122.33, tier: 2 },
    { id: 'victoria', city: 'Victoria', country: 'Canada', region: 'na', lat: 48.43, lon: -123.36, tier: 2 },
    { id: 'portland', city: 'Portland', country: 'United States', region: 'na', lat: 45.52, lon: -122.68, tier: 2 },
    { id: 'calgary', city: 'Calgary', country: 'Canada', region: 'na', lat: 51.05, lon: -114.07, tier: 2 },
    { id: 'los-angeles', city: 'Los Angeles', country: 'United States', region: 'na', lat: 34.05, lon: -118.24, tier: 1 },
    { id: 'san-francisco', city: 'San Francisco', country: 'United States', region: 'na', lat: 37.77, lon: -122.42, tier: 2 },
    { id: 'san-diego', city: 'San Diego', country: 'United States', region: 'na', lat: 32.72, lon: -117.16, tier: 2 },
    { id: 'phoenix', city: 'Phoenix', country: 'United States', region: 'na', lat: 33.45, lon: -112.07, tier: 2 },
    { id: 'denver', city: 'Denver', country: 'United States', region: 'na', lat: 39.74, lon: -104.99, tier: 2 },
    { id: 'new-york', city: 'New York', country: 'United States', region: 'na', lat: 40.71, lon: -74.01, tier: 1 },
    { id: 'boston', city: 'Boston', country: 'United States', region: 'na', lat: 42.36, lon: -71.06, tier: 2 },
    { id: 'philadelphia', city: 'Philadelphia', country: 'United States', region: 'na', lat: 39.95, lon: -75.17, tier: 2 },
    { id: 'washington-dc', city: 'Washington, D.C.', country: 'United States', region: 'na', lat: 38.91, lon: -77.04, tier: 2 },
    { id: 'miami', city: 'Miami', country: 'United States', region: 'na', lat: 25.76, lon: -80.19, tier: 2 },
    { id: 'atlanta', city: 'Atlanta', country: 'United States', region: 'na', lat: 33.75, lon: -84.39, tier: 2 },
    { id: 'chicago', city: 'Chicago', country: 'United States', region: 'na', lat: 41.88, lon: -87.63, tier: 1 },
    { id: 'detroit', city: 'Detroit', country: 'United States', region: 'na', lat: 42.33, lon: -83.05, tier: 2 },
    { id: 'minneapolis', city: 'Minneapolis', country: 'United States', region: 'na', lat: 44.98, lon: -93.27, tier: 2 },
    { id: 'dallas', city: 'Dallas', country: 'United States', region: 'na', lat: 32.78, lon: -96.80, tier: 2 },
    { id: 'houston', city: 'Houston', country: 'United States', region: 'na', lat: 29.76, lon: -95.37, tier: 2 },
    { id: 'toronto', city: 'Toronto', country: 'Canada', region: 'na', lat: 43.65, lon: -79.38, tier: 1 },
    { id: 'montreal', city: 'Montreal', country: 'Canada', region: 'na', lat: 45.50, lon: -73.57, tier: 2 },
    { id: 'ottawa', city: 'Ottawa', country: 'Canada', region: 'na', lat: 45.42, lon: -75.70, tier: 2 },
    { id: 'halifax', city: 'Halifax', country: 'Canada', region: 'na', lat: 44.65, lon: -63.57, tier: 2 },
    { id: 'anchorage', city: 'Anchorage', country: 'United States', region: 'na', lat: 61.22, lon: -149.90, tier: 1 },
    { id: 'honolulu', city: 'Honolulu', country: 'United States', region: 'na', lat: 21.31, lon: -157.86, tier: 2 },

    /* Mexico, Caribbean & Latin America */
    { id: 'mexico-city', city: 'Mexico City', country: 'Mexico', region: 'latam', lat: 19.43, lon: -99.13, tier: 1 },
    { id: 'guadalajara', city: 'Guadalajara', country: 'Mexico', region: 'latam', lat: 20.66, lon: -103.35, tier: 2 },
    { id: 'monterrey', city: 'Monterrey', country: 'Mexico', region: 'latam', lat: 25.69, lon: -100.32, tier: 2 },
    { id: 'cancun', city: 'Cancun', country: 'Mexico', region: 'latam', lat: 21.16, lon: -86.85, tier: 2 },
    { id: 'tijuana', city: 'Tijuana', country: 'Mexico', region: 'latam', lat: 32.51, lon: -117.04, tier: 2 },
    { id: 'havana', city: 'Havana', country: 'Cuba', region: 'latam', lat: 23.11, lon: -82.37, tier: 2 },
    { id: 'san-juan', city: 'San Juan', country: 'Puerto Rico', region: 'latam', lat: 18.47, lon: -66.11, tier: 2 },
    { id: 'bogota', city: 'Bogota', country: 'Colombia', region: 'latam', lat: 4.71, lon: -74.07, tier: 1 },
    { id: 'medellin', city: 'Medellin', country: 'Colombia', region: 'latam', lat: 6.24, lon: -75.58, tier: 2 },
    { id: 'lima', city: 'Lima', country: 'Peru', region: 'latam', lat: -12.05, lon: -77.04, tier: 1 },
    { id: 'cusco', city: 'Cusco', country: 'Peru', region: 'latam', lat: -13.53, lon: -71.97, tier: 2 },
    { id: 'santiago', city: 'Santiago', country: 'Chile', region: 'latam', lat: -33.45, lon: -70.67, tier: 2 },
    { id: 'rio', city: 'Rio de Janeiro', country: 'Brazil', region: 'latam', lat: -22.91, lon: -43.17, tier: 1 },
    { id: 'sao-paulo', city: 'Sao Paulo', country: 'Brazil', region: 'latam', lat: -23.55, lon: -46.63, tier: 2 },
    { id: 'salvador', city: 'Salvador', country: 'Brazil', region: 'latam', lat: -12.97, lon: -38.50, tier: 2 },
    { id: 'buenos-aires', city: 'Buenos Aires', country: 'Argentina', region: 'latam', lat: -34.60, lon: -58.38, tier: 1 },
    { id: 'montevideo', city: 'Montevideo', country: 'Uruguay', region: 'latam', lat: -34.90, lon: -56.16, tier: 2 },

    /* Europe */
    { id: 'reykjavik', city: 'Reykjavik', country: 'Iceland', region: 'eu', lat: 64.15, lon: -21.94, tier: 1 },
    { id: 'london', city: 'London', country: 'United Kingdom', region: 'eu', lat: 51.51, lon: -0.13, tier: 1 },
    { id: 'manchester', city: 'Manchester', country: 'United Kingdom', region: 'eu', lat: 53.48, lon: -2.24, tier: 2 },
    { id: 'edinburgh', city: 'Edinburgh', country: 'United Kingdom', region: 'eu', lat: 55.95, lon: -3.19, tier: 2 },
    { id: 'dublin', city: 'Dublin', country: 'Ireland', region: 'eu', lat: 53.35, lon: -6.26, tier: 2 },
    { id: 'paris', city: 'Paris', country: 'France', region: 'eu', lat: 48.86, lon: 2.35, tier: 1 },
    { id: 'lyon', city: 'Lyon', country: 'France', region: 'eu', lat: 45.76, lon: 4.84, tier: 2 },
    { id: 'marseille', city: 'Marseille', country: 'France', region: 'eu', lat: 43.30, lon: 5.37, tier: 2 },
    { id: 'amsterdam', city: 'Amsterdam', country: 'Netherlands', region: 'eu', lat: 52.37, lon: 4.90, tier: 2 },
    { id: 'brussels', city: 'Brussels', country: 'Belgium', region: 'eu', lat: 50.85, lon: 4.35, tier: 2 },
    { id: 'madrid', city: 'Madrid', country: 'Spain', region: 'eu', lat: 40.42, lon: -3.70, tier: 1 },
    { id: 'barcelona', city: 'Barcelona', country: 'Spain', region: 'eu', lat: 41.39, lon: 2.17, tier: 2 },
    { id: 'lisbon', city: 'Lisbon', country: 'Portugal', region: 'eu', lat: 38.72, lon: -9.14, tier: 2 },
    { id: 'berlin', city: 'Berlin', country: 'Germany', region: 'eu', lat: 52.52, lon: 13.40, tier: 1 },
    { id: 'munich', city: 'Munich', country: 'Germany', region: 'eu', lat: 48.14, lon: 11.58, tier: 2 },
    { id: 'hamburg', city: 'Hamburg', country: 'Germany', region: 'eu', lat: 53.55, lon: 9.99, tier: 2 },
    { id: 'zurich', city: 'Zurich', country: 'Switzerland', region: 'eu', lat: 47.37, lon: 8.54, tier: 2 },
    { id: 'vienna', city: 'Vienna', country: 'Austria', region: 'eu', lat: 48.21, lon: 16.37, tier: 2 },
    { id: 'prague', city: 'Prague', country: 'Czechia', region: 'eu', lat: 50.08, lon: 14.44, tier: 2 },
    { id: 'rome', city: 'Rome', country: 'Italy', region: 'eu', lat: 41.90, lon: 12.50, tier: 1 },
    { id: 'milan', city: 'Milan', country: 'Italy', region: 'eu', lat: 45.46, lon: 9.19, tier: 2 },
    { id: 'naples', city: 'Naples', country: 'Italy', region: 'eu', lat: 40.85, lon: 14.27, tier: 2 },
    { id: 'athens', city: 'Athens', country: 'Greece', region: 'eu', lat: 37.98, lon: 23.73, tier: 2 },
    { id: 'stockholm', city: 'Stockholm', country: 'Sweden', region: 'eu', lat: 59.33, lon: 18.07, tier: 1 },
    { id: 'oslo', city: 'Oslo', country: 'Norway', region: 'eu', lat: 59.91, lon: 10.75, tier: 2 },
    { id: 'helsinki', city: 'Helsinki', country: 'Finland', region: 'eu', lat: 60.17, lon: 24.94, tier: 2 },
    { id: 'warsaw', city: 'Warsaw', country: 'Poland', region: 'eu', lat: 52.23, lon: 21.01, tier: 1 },
    { id: 'krakow', city: 'Krakow', country: 'Poland', region: 'eu', lat: 50.06, lon: 19.95, tier: 2 },

    /* Africa & Middle East */
    { id: 'cairo', city: 'Cairo', country: 'Egypt', region: 'africa', lat: 30.04, lon: 31.24, tier: 1 },
    { id: 'alexandria', city: 'Alexandria', country: 'Egypt', region: 'africa', lat: 31.20, lon: 29.92, tier: 2 },
    { id: 'casablanca', city: 'Casablanca', country: 'Morocco', region: 'africa', lat: 33.57, lon: -7.59, tier: 2 },
    { id: 'lagos', city: 'Lagos', country: 'Nigeria', region: 'africa', lat: 6.52, lon: 3.38, tier: 1 },
    { id: 'accra', city: 'Accra', country: 'Ghana', region: 'africa', lat: 5.60, lon: -0.19, tier: 2 },
    { id: 'nairobi', city: 'Nairobi', country: 'Kenya', region: 'africa', lat: -1.29, lon: 36.82, tier: 1 },
    { id: 'addis-ababa', city: 'Addis Ababa', country: 'Ethiopia', region: 'africa', lat: 9.03, lon: 38.74, tier: 2 },
    { id: 'cape-town', city: 'Cape Town', country: 'South Africa', region: 'africa', lat: -33.92, lon: 18.42, tier: 1 },
    { id: 'johannesburg', city: 'Johannesburg', country: 'South Africa', region: 'africa', lat: -26.20, lon: 28.05, tier: 2 },
    { id: 'antananarivo', city: 'Antananarivo', country: 'Madagascar', region: 'africa', lat: -18.88, lon: 47.51, tier: 2 },
    { id: 'istanbul', city: 'Istanbul', country: 'Turkey', region: 'mena', lat: 41.01, lon: 28.98, tier: 1 },
    { id: 'ankara', city: 'Ankara', country: 'Turkey', region: 'mena', lat: 39.93, lon: 32.86, tier: 2 },
    { id: 'dubai', city: 'Dubai', country: 'UAE', region: 'mena', lat: 25.20, lon: 55.27, tier: 1 },
    { id: 'doha', city: 'Doha', country: 'Qatar', region: 'mena', lat: 25.29, lon: 51.53, tier: 2 },
    { id: 'riyadh', city: 'Riyadh', country: 'Saudi Arabia', region: 'mena', lat: 24.71, lon: 46.68, tier: 2 },

    /* Asia & Oceania */
    { id: 'mumbai', city: 'Mumbai', country: 'India', region: 'asia', lat: 19.08, lon: 72.88, tier: 1 },
    { id: 'pune', city: 'Pune', country: 'India', region: 'asia', lat: 18.52, lon: 73.86, tier: 2 },
    { id: 'bengaluru', city: 'Bengaluru', country: 'India', region: 'asia', lat: 12.97, lon: 77.59, tier: 2 },
    { id: 'delhi', city: 'New Delhi', country: 'India', region: 'asia', lat: 28.61, lon: 77.21, tier: 1 },
    { id: 'jaipur', city: 'Jaipur', country: 'India', region: 'asia', lat: 26.91, lon: 75.79, tier: 2 },
    { id: 'kolkata', city: 'Kolkata', country: 'India', region: 'asia', lat: 22.57, lon: 88.36, tier: 2 },
    { id: 'colombo', city: 'Colombo', country: 'Sri Lanka', region: 'asia', lat: 6.93, lon: 79.86, tier: 2 },
    { id: 'bangkok', city: 'Bangkok', country: 'Thailand', region: 'asia', lat: 13.76, lon: 100.50, tier: 1 },
    { id: 'hanoi', city: 'Hanoi', country: 'Vietnam', region: 'asia', lat: 21.03, lon: 105.85, tier: 2 },
    { id: 'singapore', city: 'Singapore', country: 'Singapore', region: 'asia', lat: 1.35, lon: 103.82, tier: 1 },
    { id: 'jakarta', city: 'Jakarta', country: 'Indonesia', region: 'asia', lat: -6.21, lon: 106.85, tier: 2 },
    { id: 'manila', city: 'Manila', country: 'Philippines', region: 'asia', lat: 14.60, lon: 120.98, tier: 2 },
    { id: 'taipei', city: 'Taipei', country: 'Taiwan', region: 'asia', lat: 25.03, lon: 121.57, tier: 2 },
    { id: 'hong-kong', city: 'Hong Kong', country: 'China', region: 'asia', lat: 22.32, lon: 114.17, tier: 2 },
    { id: 'shanghai', city: 'Shanghai', country: 'China', region: 'asia', lat: 31.23, lon: 121.47, tier: 2 },
    { id: 'beijing', city: 'Beijing', country: 'China', region: 'asia', lat: 39.90, lon: 116.41, tier: 2 },
    { id: 'seoul', city: 'Seoul', country: 'South Korea', region: 'asia', lat: 37.57, lon: 126.98, tier: 1 },
    { id: 'busan', city: 'Busan', country: 'South Korea', region: 'asia', lat: 35.18, lon: 129.08, tier: 2 },
    { id: 'tokyo', city: 'Tokyo', country: 'Japan', region: 'asia', lat: 35.68, lon: 139.65, tier: 1 },
    { id: 'osaka', city: 'Osaka', country: 'Japan', region: 'asia', lat: 34.69, lon: 135.50, tier: 2 },
    { id: 'kyoto', city: 'Kyoto', country: 'Japan', region: 'asia', lat: 35.01, lon: 135.77, tier: 2 },
    { id: 'sapporo', city: 'Sapporo', country: 'Japan', region: 'asia', lat: 43.06, lon: 141.35, tier: 2 },
    { id: 'sydney', city: 'Sydney', country: 'Australia', region: 'oceania', lat: -33.87, lon: 151.21, tier: 1 },
    { id: 'melbourne', city: 'Melbourne', country: 'Australia', region: 'oceania', lat: -37.81, lon: 144.96, tier: 2 },
    { id: 'brisbane', city: 'Brisbane', country: 'Australia', region: 'oceania', lat: -27.47, lon: 153.03, tier: 2 },
    { id: 'perth', city: 'Perth', country: 'Australia', region: 'oceania', lat: -31.95, lon: 115.86, tier: 2 },
    { id: 'auckland', city: 'Auckland', country: 'New Zealand', region: 'oceania', lat: -36.85, lon: 174.76, tier: 1 },
    { id: 'wellington', city: 'Wellington', country: 'New Zealand', region: 'oceania', lat: -41.29, lon: 174.78, tier: 2 }
  ];

  var NAMES_BY_REGION = {
    na: ['Maya', 'Liam', 'Chloe', 'Noah', 'Ava', 'Ethan', 'Zoe', 'Owen', 'Hannah', 'Lucas', 'Eli', 'Nora'],
    latam: ['Mateo', 'Sofia', 'Diego', 'Valentina', 'Camila', 'Santiago', 'Lucia', 'Emilio', 'Isabella', 'Gael'],
    eu: ['Clara', 'Theo', 'Freya', 'Hugo', 'Amelie', 'Oskar', 'Elena', 'Milo', 'Astrid', 'Leo', 'Maja', 'Luca'],
    africa: ['Amara', 'Zuri', 'Kofi', 'Nadia', 'Tunde', 'Lina', 'Tariq', 'Sana', 'Imani', 'Kwame'],
    mena: ['Layla', 'Omar', 'Yasmin', 'Zayd', 'Noor', 'Karim', 'Mira', 'Sami', 'Rami', 'Farah'],
    asia: ['Haruto', 'Yuki', 'Ananya', 'Min-jun', 'Sora', 'Aarav', 'Hana', 'Mei', 'Rohan', 'Ji-woo', 'Ren', 'Priya'],
    oceania: ['Isla', 'Jack', 'Ruby', 'Lachlan', 'Matilda', 'Finn', 'Poppy', 'Toby', 'Chloe', 'Archie']
  };

  var WISHES = [
    'A red wooden sled fast enough to beat my older brother down the hill.',
    'A real brass telescope so I can find Polaris from my bedroom window.',
    'A set of watercolor paints and a giant sketchbook for drawing dragons.',
    'A glowing star projector that turns my ceiling into the northern lights.',
    'A beginner acoustic guitar so I can learn to play Christmas songs.',
    'A giant box of building bricks to build a working Mars rover.',
    'Warm fuzzy mittens and a pair of ice skates in midnight blue.',
    'A cozy golden retriever puppy (or a really soft plush one if Mom says no).',
    'A science chemistry kit that makes safe rainbow volcanoes.',
    'A wooden train set with a real whistling steam engine.',
    'A pair of bright yellow roller skates with light-up wheels.',
    'A stack of mystery adventure books and a reading flashlight.',
    'A tiny tabletop drum kit so I can start a band with my friends.',
    'A snow globe with a miniature polar bear inside.',
    'A remote-control glider plane that can loop in the park.',
    'A baking set with star-shaped cookie cutters and a chef apron.',
    'A Polaroid camera to take pictures of my friends and my cat.',
    'A warm knit sweater for my dog so he stops shivering in the snow.',
    'A pocket compass and a leather adventure journal.',
    'A chess set with carved wooden pieces so Grandpa can teach me.',
    'A box of 120 colored pencils and glow-in-the-dark stickers.',
    'A mini keyboard synthesizer that makes space sounds.',
    'A bright red bicycle with a brass bell on the handlebars.',
    'A terrarium jar kit to grow tiny moss forests on my desk.'
  ];

  function pointInPoly(lon, lat, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][0], yi = poly[i][1];
      var xj = poly[j][0], yj = poly[j][1];
      var intersect = ((yi > lat) !== (yj > lat)) &&
        (lon < (xj - xi) * (lat - yi) / ((yj - yi) || 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function isLand(lon, lat) {
    for (var i = 0; i < LAND_POLYGONS.length; i++) {
      if (pointInPoly(lon, lat, LAND_POLYGONS[i])) return true;
    }
    return false;
  }

  function latLonToVec3(lat, lon, r) {
    var phi = (90 - lat) * Math.PI / 180;
    var theta = (lon + 180) * Math.PI / 180;
    return new THREE.Vector3(
      -r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(theta)
    );
  }

  function hashStr(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function generateWish(cityObj, salt) {
    var seed = hashStr(cityObj.id + ':' + (salt || 0));
    var names = NAMES_BY_REGION[cityObj.region] || NAMES_BY_REGION.na;
    var name = names[seed % names.length];
    var age = 5 + ((seed >>> 4) % 9);
    var wish = WISHES[(seed >>> 8) % WISHES.length];
    return { name: name, age: age, wish: wish };
  }

  function formatCoords(lat, lon) {
    var ns = lat >= 0 ? 'N' : 'S';
    var ew = lon >= 0 ? 'E' : 'W';
    return Math.abs(lat).toFixed(1) + '\u00B0' + ns + ', ' + Math.abs(lon).toFixed(1) + '\u00B0' + ew;
  }

  function createGlowTexture(colorHex) {
    var c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, colorHex);
    grad.addColorStop(0.28, colorHex);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    var tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  /* Procedural realistic cratered Moon texture (offline canvas, zero network) */
  function createMoonTexture() {
    var c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    var g = c.getContext('2d');
    g.fillStyle = '#c8c4b8';
    g.fillRect(0, 0, 512, 256);

    /* Subtle lunar maria (dark basalt plains) */
    var maria = [
      [140, 105, 58, 36, 0.28], [215, 92, 46, 32, 0.25], [275, 118, 52, 40, 0.22],
      [355, 100, 40, 30, 0.24], [185, 148, 36, 22, 0.18], [95, 130, 32, 26, 0.2]
    ];
    maria.forEach(function (m) {
      var grad = g.createRadialGradient(m[0], m[1], 4, m[0], m[1], m[2]);
      grad.addColorStop(0, 'rgba(68, 66, 62, ' + m[4] + ')');
      grad.addColorStop(1, 'rgba(68, 66, 62, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.ellipse(m[0], m[1], m[2], m[3], 0.2, 0, Math.PI * 2);
      g.fill();
    });

    /* Seeded craters */
    var s = 4219;
    function rnd() { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }
    for (var i = 0; i < 95; i++) {
      var cx = rnd() * 512;
      var cy = 20 + rnd() * 216;
      var r = 2 + rnd() * 11;
      g.fillStyle = 'rgba(72, 70, 66, ' + (0.14 + rnd() * 0.16) + ')';
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(245, 242, 232, ' + (0.16 + rnd() * 0.14) + ')';
      g.lineWidth = 1;
      g.beginPath();
      g.arc(cx - r * 0.15, cy - r * 0.15, r * 0.92, 0, Math.PI * 2);
      g.stroke();
    }

    var tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  /* Procedural realistic slate-gray Earth maps (albedo, bump relief, ocean/land roughness) */
  function createEarthTextures(colOcean, colOceanDeep, colLand, colBorder) {
    var w = 2048;
    var h = 1024;
    var albedoC = document.createElement('canvas');
    albedoC.width = w;
    albedoC.height = h;
    var ag = albedoC.getContext('2d');

    var bumpW = 1024;
    var bumpH = 512;
    var bumpC = document.createElement('canvas');
    bumpC.width = bumpW;
    bumpC.height = bumpH;
    var bg = bumpC.getContext('2d');

    var roughC = document.createElement('canvas');
    roughC.width = bumpW;
    roughC.height = bumpH;
    var rg = roughC.getContext('2d');

    var s = 9187;
    function rnd() { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }

    function tracePoly(ctx2d, poly, cw, ch) {
      ctx2d.beginPath();
      for (var i = 0; i < poly.length; i++) {
        var px = ((poly[i][0] + 180) / 360) * cw;
        var py = ((90 - poly[i][1]) / 180) * ch;
        if (i === 0) ctx2d.moveTo(px, py);
        else ctx2d.lineTo(px, py);
      }
      ctx2d.closePath();
    }

    function traceAllLand(ctx2d, cw, ch) {
      ctx2d.beginPath();
      for (var p = 0; p < LAND_POLYGONS.length; p++) {
        var poly = LAND_POLYGONS[p];
        for (var i = 0; i < poly.length; i++) {
          var px = ((poly[i][0] + 180) / 360) * cw;
          var py = ((90 - poly[i][1]) / 180) * ch;
          if (i === 0) ctx2d.moveTo(px, py);
          else ctx2d.lineTo(px, py);
        }
        ctx2d.closePath();
      }
    }

    /* 1. Deep obsidian ocean base with subtle bathymetric depth */
    var oceanGrad = ag.createLinearGradient(0, 0, 0, h);
    oceanGrad.addColorStop(0, colOceanDeep);
    oceanGrad.addColorStop(0.25, colOcean);
    oceanGrad.addColorStop(0.5, colOceanDeep);
    oceanGrad.addColorStop(0.75, colOcean);
    oceanGrad.addColorStop(1, colOceanDeep);
    ag.fillStyle = oceanGrad;
    ag.fillRect(0, 0, w, h);

    /* 2. Dark elevated continent silhouettes so the Fibonacci dot matrix pops cleanly */
    ag.save();
    traceAllLand(ag, w, h);
    ag.fillStyle = colBorder;
    ag.fill();
    ag.clip();

    /* Subtle polar ice-cap tint */
    var polarTop = ag.createLinearGradient(0, 0, 0, h * 0.14);
    polarTop.addColorStop(0, 'rgba(205, 210, 218, 0.15)');
    polarTop.addColorStop(1, 'rgba(205, 210, 218, 0)');
    ag.fillStyle = polarTop;
    ag.fillRect(0, 0, w, h * 0.14);

    var polarBot = ag.createLinearGradient(0, h * 0.86, 0, h);
    polarBot.addColorStop(0, 'rgba(205, 210, 218, 0)');
    polarBot.addColorStop(1, 'rgba(205, 210, 218, 0.17)');
    ag.fillStyle = polarBot;
    ag.fillRect(0, h * 0.86, w, h * 0.14);

    /* Subtle country borders */
    ag.strokeStyle = colLand;
    ag.globalAlpha = 0.14;
    ag.lineWidth = 1.2;
    ag.lineJoin = 'round';
    COUNTRY_BORDERS.forEach(function (linePts) {
      ag.beginPath();
      for (var j = 0; j < linePts.length; j++) {
        var bx = ((linePts[j][0] + 180) / 360) * w;
        var by = ((90 - linePts[j][1]) / 180) * h;
        if (j === 0) ag.moveTo(bx, by);
        else ag.lineTo(bx, by);
      }
      ag.stroke();
    });
    ag.restore();

    /* Crisp soft coastline hairline */
    ag.save();
    ag.strokeStyle = 'rgba(180, 186, 196, 0.22)';
    ag.lineWidth = 1.5;
    ag.lineJoin = 'round';
    for (var c = 0; c < LAND_POLYGONS.length; c++) {
      tracePoly(ag, LAND_POLYGONS[c], w, h);
      ag.stroke();
    }
    ag.restore();

    /* 3. Bump relief map (ocean low, land raised + subtle highland relief) */
    bg.fillStyle = '#181818';
    bg.fillRect(0, 0, bumpW, bumpH);
    bg.save();
    traceAllLand(bg, bumpW, bumpH);
    bg.fillStyle = '#787878';
    bg.fill();
    bg.clip();
    for (var b = 0; b < 220; b++) {
      var bx2 = rnd() * bumpW;
      var by2 = rnd() * bumpH;
      var br2 = 6 + rnd() * 34;
      var bgr = bg.createRadialGradient(bx2, by2, 1, bx2, by2, br2);
      bgr.addColorStop(0, rnd() > 0.35 ? 'rgba(235,235,235,0.28)' : 'rgba(60,60,60,0.22)');
      bgr.addColorStop(1, 'rgba(120,120,120,0)');
      bg.fillStyle = bgr;
      bg.beginPath();
      bg.ellipse(bx2, by2, br2, br2 * (0.4 + rnd() * 0.55), rnd() * Math.PI, 0, Math.PI * 2);
      bg.fill();
    }
    bg.restore();

    /* 4. Roughness map (oceans catch soft light sheen ~0.46; land is tactile matte ~0.88) */
    rg.fillStyle = '#767676';
    rg.fillRect(0, 0, bumpW, bumpH);
    traceAllLand(rg, bumpW, bumpH);
    rg.fillStyle = '#e0e0e0';
    rg.fill();

    var mapTex = new THREE.CanvasTexture(albedoC);
    mapTex.anisotropy = 4;
    mapTex.needsUpdate = true;

    var bumpTex = new THREE.CanvasTexture(bumpC);
    bumpTex.needsUpdate = true;

    var roughTex = new THREE.CanvasTexture(roughC);
    roughTex.needsUpdate = true;

    return { map: mapTex, bumpMap: bumpTex, roughnessMap: roughTex };
  }

  /* Procedural realistic gray & black architectural building facade textures (concrete, steel & lit glass) */
  function createBuildingTextures(variant) {
    var w = 256;
    var h = 512;
    var diffC = document.createElement('canvas');
    diffC.width = w;
    diffC.height = h;
    var dg = diffC.getContext('2d');

    var bumpC = document.createElement('canvas');
    bumpC.width = w;
    bumpC.height = h;
    var bg = bumpC.getContext('2d');

    var roughC = document.createElement('canvas');
    roughC.width = w;
    roughC.height = h;
    var rg = roughC.getContext('2d');

    var emisC = document.createElement('canvas');
    emisC.width = w;
    emisC.height = h;
    var eg = emisC.getContext('2d');

    var seed = variant === 0 ? 4129 : (variant === 1 ? 8731 : 2917);
    function rnd() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }

    /* Base structural concrete / dark anodized steel */
    var baseShade = variant === 0 ? '#1b1d22' : (variant === 1 ? '#2b2f37' : '#14161a');
    var mullionShade = variant === 0 ? '#363b45' : (variant === 1 ? '#454b56' : '#282c33');
    dg.fillStyle = baseShade;
    dg.fillRect(0, 0, w, h);

    bg.fillStyle = '#a8a8a8';
    bg.fillRect(0, 0, w, h);

    rg.fillStyle = variant === 1 ? '#c8c8c8' : '#8a8a8a';
    rg.fillRect(0, 0, w, h);

    eg.fillStyle = '#000000';
    eg.fillRect(0, 0, w, h);

    /* Subtle concrete/metal surface grain */
    for (var n = 0; n < 700; n++) {
      var gx = rnd() * w;
      var gy = rnd() * h;
      var gw = 1 + rnd() * 5;
      var gh = 1 + rnd() * 3;
      dg.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
      dg.fillRect(gx, gy, gw, gh);
    }

    /* Floor slabs & window grid */
    var floors = variant === 2 ? 18 : 14;
    var cols = variant === 0 ? 8 : 6;
    var floorH = h / floors;
    var colW = w / cols;

    for (var f = 0; f < floors; f++) {
      var fy = f * floorH;
      /* Horizontal structural spandrel / slab */
      dg.fillStyle = mullionShade;
      dg.fillRect(0, fy, w, Math.max(3, floorH * 0.24));
      bg.fillStyle = '#dcdcdc';
      bg.fillRect(0, fy, w, Math.max(3, floorH * 0.24));

      var isMechFloor = (f === 0 || f === floors - 1);
      for (var c = 0; c < cols; c++) {
        var cx = c * colW;
        /* Vertical steel mullion */
        dg.fillStyle = mullionShade;
        dg.fillRect(cx, fy, Math.max(2, colW * 0.16), floorH);
        bg.fillStyle = '#d4d4d4';
        bg.fillRect(cx, fy, Math.max(2, colW * 0.16), floorH);

        if (isMechFloor) continue;

        /* Recessed glass pane */
        var wx = cx + Math.max(2, colW * 0.18);
        var wy = fy + Math.max(3, floorH * 0.28);
        var ww = colW * 0.68;
        var wh = floorH * 0.62;

        var litRoll = rnd();
        var isLit = litRoll > 0.68;
        dg.fillStyle = isLit ? '#68707d' : (litRoll > 0.32 ? '#0e1014' : '#161920');
        dg.fillRect(wx, wy, ww, wh);

        /* Glass is glossy (dark in roughness map), recessed (dark in bump) */
        bg.fillStyle = '#383838';
        bg.fillRect(wx, wy, ww, wh);
        rg.fillStyle = '#2a2a2a';
        rg.fillRect(wx, wy, ww, wh);

        if (isLit) {
          var tone = rnd() > 0.45 ? 'rgba(215, 222, 232, 0.52)' : 'rgba(228, 220, 204, 0.45)';
          eg.fillStyle = tone;
          eg.fillRect(wx + 1, wy + 1, Math.max(1, ww - 2), Math.max(1, wh - 2));
        }
      }
    }

    var mapTex = new THREE.CanvasTexture(diffC);
    mapTex.anisotropy = 4;
    mapTex.wrapS = THREE.RepeatWrapping;
    mapTex.wrapT = THREE.RepeatWrapping;
    mapTex.needsUpdate = true;

    var bumpTex = new THREE.CanvasTexture(bumpC);
    bumpTex.wrapS = THREE.RepeatWrapping;
    bumpTex.wrapT = THREE.RepeatWrapping;
    bumpTex.needsUpdate = true;

    var roughTex = new THREE.CanvasTexture(roughC);
    roughTex.wrapS = THREE.RepeatWrapping;
    roughTex.wrapT = THREE.RepeatWrapping;
    roughTex.needsUpdate = true;

    var emisTex = new THREE.CanvasTexture(emisC);
    emisTex.wrapS = THREE.RepeatWrapping;
    emisTex.wrapT = THREE.RepeatWrapping;
    emisTex.needsUpdate = true;

    return { map: mapTex, bumpMap: bumpTex, roughnessMap: roughTex, emissiveMap: emisTex };
  }

  /* Procedural sheer drifting cloud bands (offline canvas, zero network) */
  function createCloudTexture() {
    var w = 1024;
    var h = 512;
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    var g = c.getContext('2d');
    g.clearRect(0, 0, w, h);

    var s = 6311;
    function rnd() { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }

    /* Soft atmospheric wind streaks & wispy cloud clusters */
    for (var i = 0; i < 110; i++) {
      var cx = rnd() * w;
      var cy = 36 + rnd() * (h - 72);
      var rx = 24 + rnd() * 96;
      var ry = 6 + rnd() * 22;
      var rot = (rnd() - 0.5) * 0.35;
      var alpha = 0.08 + rnd() * 0.16;

      /* Draw wrapped across seam so clouds tile seamlessly around the globe */
      for (var wrap = -1; wrap <= 1; wrap++) {
        var wx = cx + wrap * w;
        if (wx + rx < 0 || wx - rx > w) continue;
        g.save();
        g.translate(wx, cy);
        g.rotate(rot);
        var grad = g.createRadialGradient(0, 0, 2, 0, 0, rx);
        grad.addColorStop(0, 'rgba(235, 240, 248, ' + alpha + ')');
        grad.addColorStop(0.55, 'rgba(220, 226, 236, ' + (alpha * 0.45) + ')');
        grad.addColorStop(1, 'rgba(220, 226, 236, 0)');
        g.fillStyle = grad;
        g.scale(1, ry / rx);
        g.beginPath();
        g.arc(0, 0, rx, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }

    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  /* Crisp 4-point North Star flare texture (offline canvas) */
  function createStarFlareTexture(colorHex) {
    var c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    var g = c.getContext('2d');
    var cx = 64, cy = 64;

    var halo = g.createRadialGradient(cx, cy, 0, cx, cy, 56);
    halo.addColorStop(0, '#ffffff');
    halo.addColorStop(0.2, colorHex);
    halo.addColorStop(0.5, 'rgba(25,166,245,0.22)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, 128, 128);

    g.save();
    g.translate(cx, cy);
    for (var i = 0; i < 2; i++) {
      var spike = g.createLinearGradient(-56, 0, 56, 0);
      spike.addColorStop(0, 'rgba(255,255,255,0)');
      spike.addColorStop(0.44, 'rgba(255,255,255,0.55)');
      spike.addColorStop(0.5, '#ffffff');
      spike.addColorStop(0.56, 'rgba(255,255,255,0.55)');
      spike.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = spike;
      g.beginPath();
      g.ellipse(0, 0, 56, 2.4, 0, 0, Math.PI * 2);
      g.fill();
      g.rotate(Math.PI / 2);
    }
    g.restore();

    var tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  NOEL.registerApp({
    id: 'wishlist-globe',
    mount: function (root, ctx) {
      var heroWord = 'Wishlist';
      var heroLettersHtml = heroWord.split('').map(function (ch, idx, arr) {
        var pos = idx === 0 ? 'first' : (idx === arr.length - 1 ? 'last' : 'mid');
        var delay = (idx * 0.032).toFixed(3);
        return '<span class="wg-ch" data-pos="' + pos + '">' +
          '<span class="wg-ch-in" style="animation-delay:' + delay + 's">' + ch + '</span>' +
        '</span>';
      }).join('');

      root.classList.add('is-cover');

      root.innerHTML =
        '<div class="wg-vignette" aria-hidden="true"></div>' +
        '<div class="wg-globe-glow" aria-hidden="true"></div>' +
        '<div class="wg-stage">' +
          '<canvas class="wg-canvas"></canvas>' +
        '</div>' +
        '<div class="wg-cover">' +
          '<div class="wg-word-wrap">' +
            '<span class="wg-word-sub">North Pole Globe</span>' +
            '<h1 class="wg-word-title" aria-label="Wishlist Globe">' + heroLettersHtml + '</h1>' +
          '</div>' +
          '<div class="wg-colophon">' +
            '<svg class="wg-mark" viewBox="0 0 40 40" aria-hidden="true">' +
              '<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">' +
                '<path d="M20 4v32M4 20h32M9 9l22 22M31 9L9 31"/>' +
              '</g>' +
              '<circle cx="20" cy="20" r="3.2" fill="var(--wg-accent)"/>' +
            '</svg>' +
            '<span class="wg-year">2026</span>' +
            '<span class="wg-credit">North Pole<br/>Cartography</span>' +
          '</div>' +
          '<div class="wg-enter-wrap">' +
            '<button type="button" class="wg-enter-btn">' +
              '<span>Explore globe</span>' +
              '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8h9M9 4.5L12.5 8 9 11.5"/></svg>' +
            '</button>' +
          '</div>' +
        '</div>' +
        '<div class="wg-hud">' +
          '<div class="wg-brand">' +
            '<span class="wg-title">Wishlist Globe</span>' +
            '<span class="wg-counter">' +
              '<span class="wg-counter-dot"></span>' +
              '<span class="wg-counter-text">0 wishes granted</span>' +
            '</span>' +
          '</div>' +
          '<div class="wg-weather-pill">North Pole sky: clear</div>' +
        '</div>' +
        '<nav class="wg-nav" aria-label="Globe views">' +
          '<button type="button" class="wg-nav-btn" data-view="0" aria-current="step"><span class="wg-nav-lab">01 Cover</span><span class="wg-nav-tick"></span></button>' +
          '<button type="button" class="wg-nav-btn" data-view="1"><span class="wg-nav-lab">02 Globe</span><span class="wg-nav-tick"></span></button>' +
          '<button type="button" class="wg-nav-btn" data-view="2"><span class="wg-nav-lab">03 North Pole</span><span class="wg-nav-tick"></span></button>' +
          '<button type="button" class="wg-nav-btn" data-view="3"><span class="wg-nav-lab">04 Wishes</span><span class="wg-nav-tick"></span></button>' +
        '</nav>' +
        '<div class="wg-tooltip" aria-hidden="true"></div>' +
        '<aside class="wg-card" aria-live="polite">' +
          '<div class="wg-card-top">' +
            '<div>' +
              '<div class="wg-card-place"></div>' +
              '<div class="wg-card-coords"></div>' +
            '</div>' +
            '<div class="wg-card-top-right">' +
              '<svg class="wg-seal" viewBox="0 0 40 40" aria-hidden="true">' +
                '<circle class="wg-seal-path" cx="20" cy="20" r="16" fill="none" stroke="currentColor" stroke-width="1.3" pathLength="1"/>' +
                '<path class="wg-seal-path" d="M4 20h32M20 4v32" fill="none" stroke="currentColor" stroke-width="1.1" pathLength="1"/>' +
              '</svg>' +
              '<button type="button" class="wg-card-close" aria-label="Close wishlist">' +
                '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>' +
              '</button>' +
            '</div>' +
          '</div>' +
          '<div class="wg-card-child">' +
            '<h2 class="wg-card-name"></h2>' +
            '<span class="wg-card-age"></span>' +
          '</div>' +
          '<div class="wg-card-label">Christmas wish</div>' +
          '<p class="wg-card-wish"></p>' +
          '<div class="wg-card-actions">' +
            '<button type="button" class="wg-grant-btn">' +
              '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2l1.7 3.7L14 6.3l-3 2.9.8 4.1L8 11.3 4.2 13.3l.8-4.1-3-2.9 4.3-.6z"/></svg>' +
              '<span class="wg-grant-label">Grant wish</span>' +
            '</button>' +
            '<button type="button" class="wg-reroll-btn" title="Read another child\'s wish from this area">Another kid</button>' +
          '</div>' +
        '</aside>' +
        '<div class="wg-dock">' +
          '<span class="wg-hint">Drag to spin \u00B7 Zoom in for more city lights</span>' +
          '<button type="button" class="wg-btn wg-btn--accent wg-random-btn">' +
            '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><path d="M10.5 5.5L9 9l-3.5 1.5L7 7z"/></svg>' +
            '<span>Random wish</span>' +
          '</button>' +
          '<button type="button" class="wg-btn wg-btn--icon wg-zoom-in" aria-label="Zoom in">' +
            '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 3.5v9M3.5 8h9"/></svg>' +
          '</button>' +
          '<button type="button" class="wg-btn wg-btn--icon wg-zoom-out" aria-label="Zoom out">' +
            '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3.5 8h9"/></svg>' +
          '</button>' +
        '</div>' +
        '<svg class="wg-grain" aria-hidden="true">' +
          '<filter id="wg-grain-f">' +
            '<feTurbulence type="fractalNoise" baseFrequency="0.88" numOctaves="2" stitchTiles="stitch"/>' +
            '<feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.55 0"/>' +
          '</filter>' +
          '<rect width="100%" height="100%" filter="url(#wg-grain-f)"/>' +
        '</svg>';

      var stageEl = root.querySelector('.wg-stage');
      var canvasEl = root.querySelector('.wg-canvas');
      var counterTextEl = root.querySelector('.wg-counter-text');
      var weatherPillEl = root.querySelector('.wg-weather-pill');
      var enterBtn = root.querySelector('.wg-enter-btn');
      var navBtns = Array.prototype.slice.call(root.querySelectorAll('.wg-nav-btn'));
      var tooltipEl = root.querySelector('.wg-tooltip');
      var cardEl = root.querySelector('.wg-card');
      var cardPlaceEl = root.querySelector('.wg-card-place');
      var cardCoordsEl = root.querySelector('.wg-card-coords');
      var cardNameEl = root.querySelector('.wg-card-name');
      var cardAgeEl = root.querySelector('.wg-card-age');
      var cardWishEl = root.querySelector('.wg-card-wish');
      var cardCloseBtn = root.querySelector('.wg-card-close');
      var grantBtn = root.querySelector('.wg-grant-btn');
      var grantLabelEl = root.querySelector('.wg-grant-label');
      var rerollBtn = root.querySelector('.wg-reroll-btn');
      var randomBtn = root.querySelector('.wg-random-btn');
      var zoomInBtn = root.querySelector('.wg-zoom-in');
      var zoomOutBtn = root.querySelector('.wg-zoom-out');

      /* Read palette colours from CSS custom properties on .app-wishlist-globe */
      var colGlobeBase = ctx.token('--wg-globe-base') || '#0c121e';
      var colGlobeDeep = ctx.token('--wg-globe-deep') || '#060910';
      var colGlobeRim = ctx.token('--wg-globe-rim') || '#7dd3fc';
      var colAuroraA = ctx.token('--wg-aurora-a') || '#9aa3b2';
      var colAuroraB = ctx.token('--wg-aurora-b') || '#19a6f5';
      var colDotLand = ctx.token('--wg-dot-land') || '#b9cce0';
      var colBorderLine = ctx.token('--wg-border-line') || '#1d2a3d';
      var colWireGray = ctx.token('--wg-wire-gray') || '#5e7491';
      var colBuildingFill = ctx.token('--wg-building-fill') || '#131c2b';
      var colBuildingCrown = ctx.token('--wg-building-crown') || '#7dd3fc';
      var colAccent = ctx.token('--wg-accent') || '#19a6f5';
      var colPoleCore = ctx.token('--wg-pole-core') || '#ffffff';
      var colStarWarm = ctx.token('--wg-star-warm') || '#d4d8e0';
      var colStarCool = ctx.token('--wg-star-cool') || '#7e8694';

      /* Persistence: start with ZERO pre-granted arcs (arcs only appear when user grants a wish!) */
      var savedGranted = ctx.store.get('granted_v2', []);
      var grantedMap = {};
      if (Array.isArray(savedGranted)) {
        savedGranted.forEach(function (id) { grantedMap[id] = true; });
      }
      var rerollCounts = {};

      function countGranted() {
        var n = 0;
        for (var i = 0; i < CITIES.length; i++) {
          if (grantedMap[CITIES[i].id]) n++;
        }
        return n;
      }

      function persistGranted() {
        var list = [];
        for (var i = 0; i < CITIES.length; i++) {
          if (grantedMap[CITIES[i].id]) list.push(CITIES[i].id);
        }
        ctx.store.set('granted_v2', list);
        counterTextEl.textContent = list.length + (list.length === 1 ? ' wish granted' : ' wishes granted');
      }

      /* Gentle synthesized audio via shared ctx.audio */
      var activeOscs = [];
      function playChime(freqs, gainPeak, duration) {
        try {
          var audio = ctx.audio;
          if (!audio || !audio.context || !audio.output) return;
          var ac = audio.context;
          if (ac.state === 'suspended') ac.resume().catch(function () {});
          var now = ac.currentTime;
          freqs.forEach(function (freq, idx) {
            var osc = ac.createOscillator();
            var g = ac.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + idx * 0.065);
            g.gain.setValueAtTime(0.0001, now + idx * 0.065);
            g.gain.exponentialRampToValueAtTime(gainPeak, now + idx * 0.065 + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.065 + duration);
            osc.connect(g);
            g.connect(audio.output);
            osc.start(now + idx * 0.065);
            osc.stop(now + idx * 0.065 + duration + 0.04);
            activeOscs.push(osc);
            osc.onended = function () {
              var at = activeOscs.indexOf(osc);
              if (at !== -1) activeOscs.splice(at, 1);
              try { g.disconnect(); } catch (_) {}
            };
          });
        } catch (_) {}
      }

      /* Three.js setup */
      var disposables = { geos: [], mats: [], texs: [] };
      function trackGeo(g) { disposables.geos.push(g); return g; }
      function trackMat(m) { disposables.mats.push(m); return m; }
      function trackTex(t) { disposables.texs.push(t); return t; }

      var renderer = new THREE.WebGLRenderer({
        canvas: canvasEl,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

      var scene = new THREE.Scene();
      var camera = new THREE.PerspectiveCamera(40, 1, 0.1, 140);

      /* Soft studio white directional key light + cool silver rim + subtle mouse light */
      var sunLight = new THREE.DirectionalLight(0xf6f7fa, 2.05);
      sunLight.position.set(-9, 7, 9);
      scene.add(sunLight);
      var rimLight = new THREE.DirectionalLight(0xa3aab6, 0.95);
      rimLight.position.set(8, -3, -9);
      scene.add(rimLight);
      var mouseLight = new THREE.PointLight(0xdce2ec, 1.35, 16);
      mouseLight.position.set(-2.5, 2.2, 4.5);
      scene.add(mouseLight);
      scene.add(new THREE.HemisphereLight(0x88909c, 0x08090c, 0.85));

      /* Spherical orbiting camera with opening 3D entrance glide + subtle pointer parallax */
      var isCover = true;
      var activeView = 0;
      var camYaw = 1.32;
      var camPitch = 0.22;
      var camRadius = ctx.env.reducedMotion ? 5.95 : 7.15;
      var targetRadius = 5.95;
      var targetYaw = ctx.env.reducedMotion ? null : 1.12;
      var targetPitch = ctx.env.reducedMotion ? null : 0.30;
      var velYaw = 0;
      var velPitch = 0;
      var ptrX = 0;
      var ptrY = 0;
      var ptrTX = 0;
      var ptrTY = 0;
      var isDragging = false;
      var lastInteractionAt = -10;
      var autoRotateEnabled = !ctx.env.reducedMotion;
      var selectedCity = null;
      var hoveredCity = null;

      function syncNav(viewIdx) {
        activeView = viewIdx;
        navBtns.forEach(function (btn, idx) {
          if (idx === viewIdx) btn.setAttribute('aria-current', 'step');
          else btn.removeAttribute('aria-current');
        });
      }

      function exitCover(nextView) {
        if (!isCover) return;
        isCover = false;
        root.classList.remove('is-cover');
        syncNav(typeof nextView === 'number' ? nextView : 1);
      }

      function updateCameraFromOrbit() {
        var parallaxYaw = isDragging ? 0 : ptrX * 0.08;
        var parallaxPitch = isDragging ? 0 : -ptrY * 0.05;
        var p = Math.max(-1.32, Math.min(1.32, camPitch + parallaxPitch));
        var y = camYaw + parallaxYaw;
        var cp = Math.cos(p);
        camera.position.set(
          camRadius * cp * Math.cos(y),
          camRadius * Math.sin(p),
          camRadius * cp * Math.sin(y)
        );
        camera.lookAt(0, isCover ? -0.14 : 0, 0);
      }
      updateCameraFromOrbit();

      var globeGroup = new THREE.Group();
      scene.add(globeGroup);

      /* Layered starfield: distant cool stars + warm brighter stars */
      var dotTex = trackTex(createGlowTexture('#ffffff'));
      var warmStarTex = trackTex(createGlowTexture(colStarWarm));
      var coolStarTex = trackTex(createGlowTexture(colStarCool));

      function buildStarLayer(count, minR, maxR, size, opacity, colorHex, tex, seedStart) {
        var pos = new Float32Array(count * 3);
        var sd = seedStart;
        function rnd() { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; }
        for (var i = 0; i < count; i++) {
          var sr = minR + rnd() * (maxR - minR);
          var st = rnd() * Math.PI * 2;
          var sp = Math.acos(2 * rnd() - 1);
          pos[i * 3] = sr * Math.sin(sp) * Math.cos(st);
          pos[i * 3 + 1] = sr * Math.cos(sp);
          pos[i * 3 + 2] = sr * Math.sin(sp) * Math.sin(st);
        }
        var geo = trackGeo(new THREE.BufferGeometry());
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        var mat = trackMat(new THREE.PointsMaterial({
          color: new THREE.Color(colorHex),
          map: tex,
          size: size,
          transparent: true,
          opacity: opacity,
          depthWrite: false,
          sizeAttenuation: true
        }));
        var pts = new THREE.Points(geo, mat);
        scene.add(pts);
        return { pts: pts, mat: mat };
      }

      var coolStars = buildStarLayer(320, 24, 58, 0.22, 0.72, colStarCool, coolStarTex, 2027);
      var warmStars = buildStarLayer(95, 20, 44, 0.42, 0.92, colStarWarm, warmStarTex, 1337);

      /* Realistic 3D Moon framed visibly in the upper-left sky */
      var moonTex = trackTex(createMoonTexture());
      var moonGeo = trackGeo(new THREE.SphereGeometry(0.56, 40, 40));
      var moonMat = trackMat(new THREE.MeshStandardMaterial({
        map: moonTex,
        roughness: 0.92,
        metalness: 0.04
      }));
      var moonMesh = new THREE.Mesh(moonGeo, moonMat);
      moonMesh.position.set(-5.8, 2.35, -3.4);
      scene.add(moonMesh);

      var moonHaloMat = trackMat(new THREE.SpriteMaterial({
        map: trackTex(createGlowTexture(colGlobeRim)),
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      var moonHalo = new THREE.Sprite(moonHaloMat);
      moonHalo.position.copy(moonMesh.position);
      moonHalo.scale.set(2.1, 2.1, 1);
      scene.add(moonHalo);

      /* Pitch-black matte core sphere (matches 21st.dev Wireframe Dotted Globe contrast) */
      var coreGeo = trackGeo(new THREE.SphereGeometry(GLOBE_RADIUS, 72, 72));
      var coreMat = trackMat(new THREE.MeshBasicMaterial({
        color: new THREE.Color(colGlobeDeep)
      }));
      globeGroup.add(new THREE.Mesh(coreGeo, coreMat));

      /* Hidden cloud placeholder (kept for animation loop compatibility, zero haze) */
      var cloudMesh = { rotation: { y: 0 } };

      /* 21st.dev Wireframe Dotted Globe: dense, crisp light-gray halftone dot matrix */
      var dotPositions = [];
      var dotNormals = [];
      var dotSeeds = [];
      var totalFib = 26000;
      var goldenAngle = Math.PI * (3 - Math.sqrt(5));
      for (var fi = 0; fi < totalFib; fi++) {
        var fy = 1 - (fi / (totalFib - 1)) * 2;
        var fr = Math.sqrt(Math.max(0, 1 - fy * fy));
        var ftheta = goldenAngle * fi;
        var fx = Math.cos(ftheta) * fr;
        var fz = Math.sin(ftheta) * fr;
        var flat = Math.asin(Math.max(-1, Math.min(1, fy))) * (180 / Math.PI);
        var flon = Math.atan2(fz, -fx) * (180 / Math.PI) - 180;
        if (flon < -180) flon += 360;
        if (flon > 180) flon -= 360;
        if (isLand(flon, flat)) {
          var rad = GLOBE_RADIUS * 1.003;
          dotPositions.push(fx * rad, fy * rad, fz * rad);
          dotNormals.push(fx, fy, fz);
          dotSeeds.push(((fi * 2654435761) >>> 0) / 4294967296);
        }
      }
      var landDotsGeo = trackGeo(new THREE.BufferGeometry());
      landDotsGeo.setAttribute('position', new THREE.Float32BufferAttribute(dotPositions, 3));
      landDotsGeo.setAttribute('aNormal', new THREE.Float32BufferAttribute(dotNormals, 3));
      landDotsGeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(dotSeeds, 1));

      var landDotsMat = trackMat(new THREE.ShaderMaterial({
        uniforms: {
          time: { value: 0 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
          uDotColor: { value: new THREE.Color(colDotLand) },
          uAccentColor: { value: new THREE.Color(colAccent) },
          uRimColor: { value: new THREE.Color(colGlobeRim) },
          pointLightPos: { value: new THREE.Vector3(-2.5, 2.2, 4.5) }
        },
        vertexShader: [
          'attribute vec3 aNormal;',
          'attribute float aSeed;',
          'uniform float uPixelRatio;',
          'varying vec3 vViewNormal;',
          'varying vec3 vWorldPos;',
          'varying float vSeed;',
          'void main() {',
          '  vSeed = aSeed;',
          '  vViewNormal = normalize(normalMatrix * aNormal);',
          '  vec4 worldPos = modelMatrix * vec4(position, 1.0);',
          '  vWorldPos = worldPos.xyz;',
          '  vec4 mvPos = viewMatrix * worldPos;',
          '  gl_PointSize = clamp((13.5 * uPixelRatio) / max(1.0, -mvPos.z), 1.8, 4.2);',
          '  gl_Position = projectionMatrix * mvPos;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform float time;',
          'uniform vec3 uDotColor;',
          'uniform vec3 uAccentColor;',
          'uniform vec3 uRimColor;',
          'uniform vec3 pointLightPos;',
          'varying vec3 vViewNormal;',
          'varying vec3 vWorldPos;',
          'varying float vSeed;',
          'void main() {',
          '  vec2 uv = gl_PointCoord - 0.5;',
          '  float dist = length(uv);',
          '  if (dist > 0.5) discard;',
          '  float circle = smoothstep(0.5, 0.24, dist);',
          '  float facing = dot(normalize(vViewNormal), vec3(0.0, 0.0, 1.0));',
          '  if (facing < 0.02) discard;',
          '  float frontMask = smoothstep(0.02, 0.18, facing);',
          '  float ptrDist = length(pointLightPos - vWorldPos);',
          '  float ptrGlow = smoothstep(1.6, 0.2, ptrDist) * 0.22;',
          '  vec3 col = mix(uDotColor, uRimColor, ptrGlow);',
          '  float alpha = circle * frontMask * 0.88;',
          '  gl_FragColor = vec4(col, alpha);',
          '}'
        ].join('\n'),
        transparent: true,
        depthWrite: false
      }));
      var landDotsMesh = new THREE.Points(landDotsGeo, landDotsMat);
      globeGroup.add(landDotsMesh);

      /* Crisp medium-gray vector continent outlines hugging the sphere */
      var coastPts = [];
      var coastR = GLOBE_RADIUS * 1.0025;
      for (var cp = 0; cp < LAND_POLYGONS.length; cp++) {
        var cpoly = LAND_POLYGONS[cp];
        for (var ci = 0; ci < cpoly.length; ci++) {
          var pA = cpoly[ci];
          var pB = cpoly[(ci + 1) % cpoly.length];
          var vA = latLonToVec3(pA[1], pA[0], coastR);
          var vB = latLonToVec3(pB[1], pB[0], coastR);
          coastPts.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z);
        }
      }
      var coastGeo = trackGeo(new THREE.BufferGeometry());
      coastGeo.setAttribute('position', new THREE.Float32BufferAttribute(coastPts, 3));
      var coastMat = trackMat(new THREE.LineBasicMaterial({
        color: new THREE.Color(colDotLand),
        transparent: true,
        opacity: 0.55,
        depthWrite: false
      }));
      globeGroup.add(new THREE.LineSegments(coastGeo, coastMat));

      /* Crisp 15-degree geodesic lat/lon wireframe graticule */
      var gratPts = [];
      var gratR = GLOBE_RADIUS * 1.0015;
      for (var latG = -75; latG <= 75; latG += 15) {
        var phiG = (90 - latG) * (Math.PI / 180);
        var sinPhi = Math.sin(phiG);
        var cosPhi = Math.cos(phiG);
        for (var segG = 0; segG < 72; segG++) {
          var th1 = (segG / 72) * Math.PI * 2;
          var th2 = ((segG + 1) / 72) * Math.PI * 2;
          gratPts.push(
            -gratR * sinPhi * Math.cos(th1), gratR * cosPhi, gratR * sinPhi * Math.sin(th1),
            -gratR * sinPhi * Math.cos(th2), gratR * cosPhi, gratR * sinPhi * Math.sin(th2)
          );
        }
      }
      for (var lonG = 0; lonG < 180; lonG += 15) {
        var thG = lonG * (Math.PI / 180);
        for (var segL = 0; segL < 64; segL++) {
          var ph1 = (segL / 64) * Math.PI * 2;
          var ph2 = ((segL + 1) / 64) * Math.PI * 2;
          gratPts.push(
            -gratR * Math.sin(ph1) * Math.cos(thG), gratR * Math.cos(ph1), gratR * Math.sin(ph1) * Math.sin(thG),
            -gratR * Math.sin(ph2) * Math.cos(thG), gratR * Math.cos(ph2), gratR * Math.sin(ph2) * Math.sin(thG)
          );
        }
      }
      var gratGeo = trackGeo(new THREE.BufferGeometry());
      gratGeo.setAttribute('position', new THREE.Float32BufferAttribute(gratPts, 3));
      var gratMat = trackMat(new THREE.LineBasicMaterial({
        color: new THREE.Color(colWireGray),
        transparent: true,
        opacity: 0.42,
        depthWrite: false
      }));
      globeGroup.add(new THREE.LineSegments(gratGeo, gratMat));

      /* Sleek tilted orbital rings framing the planet */
      function buildOrbitRing(radius, opacity, tiltX, tiltZ, colorHex) {
        var ringPts = [];
        for (var oi = 0; oi <= 128; oi++) {
          var oa = (oi / 128) * Math.PI * 2;
          ringPts.push(new THREE.Vector3(Math.cos(oa) * radius, 0, Math.sin(oa) * radius));
        }
        var oGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(ringPts));
        var oMat = trackMat(new THREE.LineBasicMaterial({
          color: new THREE.Color(colorHex),
          transparent: true,
          opacity: opacity,
          depthWrite: false
        }));
        var oLine = new THREE.Line(oGeo, oMat);
        oLine.rotation.x = tiltX;
        oLine.rotation.z = tiltZ;
        globeGroup.add(oLine);
        return oLine;
      }
      var orbitRing1 = buildOrbitRing(GLOBE_RADIUS * 1.24, 0.16, 0.42, -0.24, colGlobeRim);
      var orbitRing2 = buildOrbitRing(GLOBE_RADIUS * 1.35, 0.09, -0.58, 0.36, colWireGray);

      /* 3D realistic gray & black textured architectural city skylines rising radially out of the globe */
      var bldgMats = [0, 1, 2].map(function (v) {
        var bTex = createBuildingTextures(v);
        trackTex(bTex.map);
        trackTex(bTex.bumpMap);
        trackTex(bTex.roughnessMap);
        trackTex(bTex.emissiveMap);
        return trackMat(new THREE.MeshStandardMaterial({
          map: bTex.map,
          bumpMap: bTex.bumpMap,
          bumpScale: 0.008,
          roughnessMap: bTex.roughnessMap,
          roughness: 0.92,
          metalness: 0.38,
          emissive: new THREE.Color(colBuildingCrown),
          emissiveMap: bTex.emissiveMap,
          emissiveIntensity: 0.72
        }));
      });

      var bldgRoofMat = trackMat(new THREE.MeshStandardMaterial({
        color: new THREE.Color(colBuildingFill),
        roughness: 0.75,
        metalness: 0.32
      }));

      var bldgEdgeGrayMat = trackMat(new THREE.LineBasicMaterial({
        color: new THREE.Color(colWireGray),
        transparent: true,
        opacity: 0.32
      }));
      var bldgEdgeAccentMat = trackMat(new THREE.LineBasicMaterial({
        color: new THREE.Color(colGlobeRim),
        transparent: true,
        opacity: 0.45
      }));
      var bldgBasePadMat = trackMat(new THREE.MeshBasicMaterial({
        color: new THREE.Color(colGlobeRim),
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false
      }));

      /* Shift unit box so y=0 is anchored cleanly at the planet surface */
      var unitBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
      unitBoxGeo.translate(0, 0.5, 0);
      var unitEdgesGeo = trackGeo(new THREE.EdgesGeometry(unitBoxGeo));
      var padRingGeo = trackGeo(new THREE.RingGeometry(0.036, 0.056, 20));
      var upVec = new THREE.Vector3(0, 1, 0);
      var cityBuildings = {};
      var citySpireHeights = {};

      CITIES.forEach(function (city, cIdx) {
        var isT1 = city.tier === 1;
        var seed = hashStr('bldg:' + city.id);
        function nextR() {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          return seed / 4294967296;
        }
        var surfacePos = latLonToVec3(city.lat, city.lon, GLOBE_RADIUS * 0.996);
        var normal = surfacePos.clone().normalize();
        var cluster = new THREE.Group();
        cluster.position.copy(surfacePos);
        cluster.quaternion.setFromUnitVectors(upVec, normal);

        /* Subtle circular urban base pad anchored on the surface */
        var padMat = trackMat(bldgBasePadMat.clone());
        padMat.opacity = isT1 ? 0.24 : 0.0;
        var padMesh = new THREE.Mesh(padRingGeo, padMat);
        padMesh.rotation.x = -Math.PI * 0.5;
        padMesh.position.y = 0.004;
        if (!isT1) padMesh.scale.setScalar(0.68);
        cluster.add(padMesh);

        var towerGroup = new THREE.Group();
        var heroHeight = isT1 ? (0.24 + nextR() * 0.14) : (0.08 + nextR() * 0.05);
        citySpireHeights[city.id] = heroHeight;

        /* Multi-tiered central hero skyscraper (podium + shaft + slender spire + roof penthouse) */
        var podiumW = isT1 ? 0.054 : 0.028;
        var podiumH = heroHeight * 0.34;
        var podium = new THREE.Mesh(unitBoxGeo, bldgMats[0]);
        podium.scale.set(podiumW, podiumH, podiumW);
        podium.add(new THREE.LineSegments(unitEdgesGeo, bldgEdgeGrayMat));
        towerGroup.add(podium);

        var shaftW = podiumW * 0.68;
        var shaftH = heroHeight * 0.72;
        var shaft = new THREE.Mesh(unitBoxGeo, bldgMats[2]);
        shaft.scale.set(shaftW, shaftH, shaftW);
        shaft.rotation.y = Math.PI * 0.25;
        shaft.add(new THREE.LineSegments(unitEdgesGeo, bldgEdgeAccentMat));
        towerGroup.add(shaft);

        var spireW = podiumW * 0.30;
        var spire = new THREE.Mesh(unitBoxGeo, bldgMats[1]);
        spire.scale.set(spireW, heroHeight * 0.94, spireW);
        spire.add(new THREE.LineSegments(unitEdgesGeo, bldgEdgeAccentMat));
        towerGroup.add(spire);

        /* Sleek rooftop mechanical cap / antenna base */
        var cap = new THREE.Mesh(unitBoxGeo, bldgRoofMat);
        cap.scale.set(spireW * 0.52, heroHeight, spireW * 0.52);
        towerGroup.add(cap);

        /* Surrounding textured architectural skyline towers */
        var towerCount = isT1 ? (7 + Math.floor(nextR() * 4)) : (2 + Math.floor(nextR() * 2));
        for (var b = 0; b < towerCount; b++) {
          var bw = isT1 ? (0.025 + nextR() * 0.024) : (0.014 + nextR() * 0.012);
          var bd = isT1 ? (0.025 + nextR() * 0.024) : (0.014 + nextR() * 0.012);
          var bh = isT1 ? (0.075 + nextR() * 0.145) : (0.032 + nextR() * 0.058);
          var angle = (b / towerCount) * Math.PI * 2 + nextR() * 0.55;
          var spread = isT1 ? (0.035 + nextR() * 0.048) : (0.020 + nextR() * 0.024);

          var matIdx = Math.floor(nextR() * bldgMats.length);
          var tower = new THREE.Mesh(unitBoxGeo, bldgMats[matIdx]);
          tower.scale.set(bw, bh, bd);
          tower.position.set(Math.cos(angle) * spread, 0, Math.sin(angle) * spread);
          tower.rotation.y = nextR() * Math.PI * 0.5;
          if (b % 2 === 0 || isT1) {
            tower.add(new THREE.LineSegments(unitEdgesGeo, bldgEdgeGrayMat));
          }
          towerGroup.add(tower);
        }

        var initialRise = isT1 ? 0.88 : 0;
        towerGroup.scale.y = initialRise;
        cluster.add(towerGroup);
        globeGroup.add(cluster);

        cityBuildings[city.id] = {
          cluster: cluster,
          towerGroup: towerGroup,
          padMat: padMat,
          isT2: !isT1,
          scaleY: initialRise,
          delay: (cIdx % 12) * 0.03
        };
      });

      /* Crisp ~2px white/silver outer circle stroke + subtle halo (21st.dev Wireframe Dotted Globe rim) */
      var innerAtmosGeo = trackGeo(new THREE.SphereGeometry(GLOBE_RADIUS * 1.005, 96, 96));
      var innerAtmosMat = trackMat(new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(colGlobeRim) }
        },
        vertexShader: [
          'varying vec3 vNormal;',
          'varying vec3 vViewDir;',
          'void main() {',
          '  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);',
          '  vNormal = normalize(normalMatrix * normal);',
          '  vViewDir = normalize(-mvPos.xyz);',
          '  gl_Position = projectionMatrix * mvPos;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform vec3 uColor;',
          'varying vec3 vNormal;',
          'varying vec3 vViewDir;',
          'void main() {',
          '  float ndotv = max(0.0, dot(vNormal, vViewDir));',
          '  float edgeLine = smoothstep(0.24, 0.06, ndotv) * 0.92;',
          '  gl_FragColor = vec4(uColor, edgeLine);',
          '}'
        ].join('\n'),
        transparent: true,
        depthWrite: false
      }));
      globeGroup.add(new THREE.Mesh(innerAtmosGeo, innerAtmosMat));

      var atmosGeo = trackGeo(new THREE.SphereGeometry(GLOBE_RADIUS * 1.08, 64, 64));
      var atmosMat = trackMat(new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(colGlobeRim) }
        },
        vertexShader: [
          'varying vec3 vNormal;',
          'varying vec3 vViewDir;',
          'void main() {',
          '  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);',
          '  vNormal = normalize(normalMatrix * normal);',
          '  vViewDir = normalize(-mvPos.xyz);',
          '  gl_Position = projectionMatrix * mvPos;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform vec3 uColor;',
          'varying vec3 vNormal;',
          'varying vec3 vViewDir;',
          'void main() {',
          '  float rim = max(0.0, dot(-vNormal, vViewDir));',
          '  float glow = pow(rim, 4.5) * 0.22;',
          '  gl_FragColor = vec4(uColor, glow);',
          '}'
        ].join('\n'),
        transparent: true,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      globeGroup.add(new THREE.Mesh(atmosGeo, atmosMat));

      /* Swirling Polar Aurora Crown hovering above the Arctic Circle */
      var auroraGeo = trackGeo(new THREE.CylinderGeometry(0.56, 0.44, 0.24, 64, 1, true));
      var auroraMat = trackMat(new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uColA: { value: new THREE.Color(colAuroraA) },
          uColB: { value: new THREE.Color(colAuroraB) }
        },
        vertexShader: [
          'uniform float uTime;',
          'varying vec2 vUv;',
          'void main() {',
          '  vUv = uv;',
          '  vec3 p = position;',
          '  float wave = sin(uv.x * 18.8495 + uTime * 1.2) * 0.032 + cos(uv.x * 12.566 - uTime * 0.8) * 0.02;',
          '  p.x += normalize(p.xz).x * wave;',
          '  p.z += normalize(p.xz).y * wave;',
          '  p.y += sin(uv.x * 25.132 + uTime * 0.9) * 0.018;',
          '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform vec3 uColA;',
          'uniform vec3 uColB;',
          'varying vec2 vUv;',
          'void main() {',
          '  float vert = sin(vUv.y * 3.14159);',
          '  float curtain = 0.55 + 0.45 * sin(vUv.x * 31.4159 + uTime * 1.4 + vUv.y * 3.0);',
          '  float shimmer = 0.65 + 0.35 * cos(vUv.x * 18.8495 - uTime * 0.9);',
          '  vec3 col = mix(uColA, uColB, smoothstep(0.35, 0.95, vUv.y) * 0.35);',
          '  float alpha = vert * vert * curtain * shimmer * 0.18;',
          '  gl_FragColor = vec4(col, alpha);',
          '}'
        ].join('\n'),
        transparent: true,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      var auroraMesh = new THREE.Mesh(auroraGeo, auroraMat);
      auroraMesh.position.set(0, GLOBE_RADIUS * 0.97, 0);
      globeGroup.add(auroraMesh);

      /* Glowing North Star beacon at the North Pole */
      var northPolePos = latLonToVec3(NORTH_POLE.lat, NORTH_POLE.lon, GLOBE_RADIUS * 1.015);
      var poleCoreGeo = trackGeo(new THREE.SphereGeometry(0.022, 16, 16));
      var poleCoreMat = trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color(colPoleCore) }));
      var poleCoreMesh = new THREE.Mesh(poleCoreGeo, poleCoreMat);
      poleCoreMesh.position.copy(northPolePos);
      globeGroup.add(poleCoreMesh);

      var poleFlareMat = trackMat(new THREE.SpriteMaterial({
        map: trackTex(createStarFlareTexture(colAccent)),
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      var poleFlare = new THREE.Sprite(poleFlareMat);
      poleFlare.position.copy(northPolePos);
      poleFlare.scale.set(0.32, 0.32, 1);
      globeGroup.add(poleFlare);

      /* City wish markers (single accent color for all pins, halos, and rings) */
      var pinHitMeshes = [];
      var cityVisuals = {};
      var tier1DotGeo = trackGeo(new THREE.SphereGeometry(0.014, 12, 12));
      var tier2DotGeo = trackGeo(new THREE.SphereGeometry(0.010, 10, 10));
      var tier1HitGeo = trackGeo(new THREE.SphereGeometry(0.08, 10, 10));
      var tier2HitGeo = trackGeo(new THREE.SphereGeometry(0.055, 8, 8));
      var ringGeo = trackGeo(new THREE.RingGeometry(0.028, 0.035, 24));
      var hitInvisibleMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
      var accentGlowTex = trackTex(createGlowTexture(colAccent));

      CITIES.forEach(function (city, idx) {
        var isT2 = city.tier === 2;
        var spireH = citySpireHeights[city.id] || (isT2 ? 0.08 : 0.24);
        var pos = latLonToVec3(city.lat, city.lon, GLOBE_RADIUS + spireH + (isT2 ? 0.018 : 0.026));
        var isGranted = !!grantedMap[city.id];

        var dotMat = trackMat(new THREE.MeshBasicMaterial({
          color: new THREE.Color(colAccent),
          transparent: true,
          opacity: isT2 ? 0 : 1
        }));
        var dotMesh = new THREE.Mesh(isT2 ? tier2DotGeo : tier1DotGeo, dotMat);
        dotMesh.position.copy(pos);
        globeGroup.add(dotMesh);

        var glowMat = trackMat(new THREE.SpriteMaterial({
          map: accentGlowTex,
          transparent: true,
          opacity: isT2 ? 0 : (isGranted ? 0.88 : 0.65),
          blending: THREE.AdditiveBlending,
          depthWrite: false
        }));
        var glowSprite = new THREE.Sprite(glowMat);
        glowSprite.position.copy(pos);
        var baseGlow = isT2 ? 0.08 : 0.115;
        glowSprite.scale.set(baseGlow, baseGlow, 1);
        globeGroup.add(glowSprite);

        var ringMat = trackMat(new THREE.MeshBasicMaterial({
          color: new THREE.Color(colAccent),
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false
        }));
        var ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.position.copy(pos.clone().multiplyScalar(1.002));
        ringMesh.lookAt(pos.clone().multiplyScalar(2));
        globeGroup.add(ringMesh);

        var hitMesh = new THREE.Mesh(isT2 ? tier2HitGeo : tier1HitGeo, hitInvisibleMat);
        hitMesh.position.copy(pos);
        hitMesh.userData.city = city;
        globeGroup.add(hitMesh);
        pinHitMeshes.push(hitMesh);

        cityVisuals[city.id] = {
          city: city,
          pos: pos,
          isT2: isT2,
          baseGlow: baseGlow,
          dotMesh: dotMesh,
          dotMat: dotMat,
          glowSprite: glowSprite,
          glowMat: glowMat,
          ringMesh: ringMesh,
          ringMat: ringMat,
          phase: idx * 0.47
        };
      });

      /* Golden curved arcs (ONLY drawn for wishes the user grants!) */
      var activeArcs = [];
      var arcByCity = {};
      var sparkGeo = trackGeo(new THREE.SphereGeometry(0.018, 10, 10));

      function addGrantedArc(cityId, animateIn) {
        if (arcByCity[cityId]) return;
        var vis = cityVisuals[cityId];
        if (!vis) return;

        var start = vis.pos.clone();
        var end = northPolePos.clone();
        var dist = start.distanceTo(end);
        var mid = start.clone().add(end).multiplyScalar(0.5);
        var lift = GLOBE_RADIUS + Math.min(1.02, Math.max(0.28, dist * 0.34));
        mid.normalize().multiplyScalar(lift);

        var curve = new THREE.QuadraticBezierCurve3(start, mid, end);
        var segments = 56;
        var pts = curve.getPoints(segments);
        var arcGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(pts));
        arcGeo.setDrawRange(0, animateIn ? 0 : segments + 1);

        var arcMat = trackMat(new THREE.LineBasicMaterial({
          color: new THREE.Color(colAccent),
          transparent: true,
          opacity: 0.82
        }));
        var line = new THREE.Line(arcGeo, arcMat);
        globeGroup.add(line);

        var sparkMat = trackMat(new THREE.MeshBasicMaterial({
          color: new THREE.Color(colAccent)
        }));
        var spark = new THREE.Mesh(sparkGeo, sparkMat);
        spark.position.copy(start);
        globeGroup.add(spark);

        var record = {
          cityId: cityId,
          curve: curve,
          geo: arcGeo,
          totalVerts: segments + 1,
          drawProgress: animateIn ? 0 : 1,
          spark: spark,
          sparkT: 0
        };
        activeArcs.push(record);
        arcByCity[cityId] = record;

        vis.dotMat.color.set(colAccent);
        vis.glowMat.map = accentGlowTex;
        vis.ringMat.color.set(colAccent);
      }

      /* Restore only previously user-granted arcs */
      CITIES.forEach(function (c) {
        if (grantedMap[c.id]) addGrantedArc(c.id, false);
      });
      persistGranted();

      /* Weather-reactive ambient snow particles */
      var snowCount = 160;
      var snowPos = new Float32Array(snowCount * 3);
      for (var k = 0; k < snowCount; k++) {
        snowPos[k * 3] = (Math.random() - 0.5) * 10;
        snowPos[k * 3 + 1] = (Math.random() - 0.5) * 7;
        snowPos[k * 3 + 2] = (Math.random() - 0.5) * 10;
      }
      var snowGeo = trackGeo(new THREE.BufferGeometry());
      snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
      var snowMat = trackMat(new THREE.PointsMaterial({
        color: new THREE.Color(colPoleCore),
        size: 0.036,
        map: dotTex,
        transparent: true,
        opacity: 0,
        depthWrite: false
      }));
      scene.add(new THREE.Points(snowGeo, snowMat));

      var currentWeather = ctx.state.get('world.weather') || 'clear';
      function applyWeather(w) {
        currentWeather = w || 'clear';
        weatherPillEl.textContent = 'North Pole sky: ' + currentWeather;
        if (currentWeather === 'clear') snowMat.opacity = 0;
        else if (currentWeather === 'snow') snowMat.opacity = 0.45;
        else snowMat.opacity = 0.78;
      }
      applyWeather(currentWeather);
      ctx.state.watch('world.weather', applyWeather);

      /* Focus camera smoothly on a city (and gently zoom closer so nearby city lights bloom!) */
      function focusCity(city, zoomCloser) {
        var pos = latLonToVec3(city.lat, city.lon, 1).normalize();
        var desiredYaw = Math.atan2(pos.z, pos.x);
        var diff = ((desiredYaw - camYaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
        targetYaw = camYaw + diff;
        targetPitch = Math.max(-1.05, Math.min(1.05, Math.asin(pos.y)));
        if (zoomCloser && targetRadius > 4.2) {
          targetRadius = 3.85;
        }
        velYaw = 0;
        velPitch = 0;
      }

      /* Render wishlist card */
      function renderCard(city) {
        var salt = rerollCounts[city.id] || 0;
        var data = generateWish(city, salt);
        var isGranted = !!grantedMap[city.id];

        cardPlaceEl.textContent = city.city + ', ' + city.country;
        cardCoordsEl.textContent = formatCoords(city.lat, city.lon);
        cardNameEl.textContent = data.name;
        cardAgeEl.textContent = 'Age ' + data.age;
        cardWishEl.textContent = '\u201C' + data.wish + '\u201D';

        if (isGranted) {
          grantBtn.classList.add('is-granted');
          grantLabelEl.textContent = 'Wish granted';
        } else {
          grantBtn.classList.remove('is-granted');
          grantLabelEl.textContent = 'Grant wish';
        }
        cardEl.classList.add('is-open');
      }

      function selectCity(city) {
        exitCover(3);
        selectedCity = city;
        root.classList.add('has-card');
        focusCity(city, true);
        renderCard(city);
        playChime([523.25, 659.25], 0.05, 0.28);
      }

      function closeCard() {
        selectedCity = null;
        root.classList.remove('has-card');
        cardEl.classList.remove('is-open');
        if (!isCover && activeView === 3) syncNav(1);
        lastInteractionAt = performance.now() / 1000;
      }

      function pickRandomWish() {
        var ungranted = CITIES.filter(function (c) { return !grantedMap[c.id]; });
        var pool = ungranted.length ? ungranted : CITIES;
        var pick = pool[Math.floor(Math.random() * pool.length)];
        if (pick) selectCity(pick);
      }

      function setView(viewIdx) {
        if (viewIdx === 0) {
          closeCard();
          isCover = true;
          root.classList.add('is-cover');
          syncNav(0);
          targetYaw = 1.12;
          targetPitch = 0.30;
          targetRadius = 5.95;
          return;
        }
        if (viewIdx === 1) {
          closeCard();
          exitCover(1);
          syncNav(1);
          targetYaw = camYaw;
          targetPitch = 0.34;
          targetRadius = 5.15;
          return;
        }
        if (viewIdx === 2) {
          closeCard();
          exitCover(2);
          syncNav(2);
          targetYaw = camYaw;
          targetPitch = 1.24;
          targetRadius = 4.65;
          return;
        }
        if (viewIdx === 3) {
          pickRandomWish();
        }
      }

      ctx.on(enterBtn, 'click', function () {
        setView(1);
        playChime([440, 554.37], 0.04, 0.26);
      });

      navBtns.forEach(function (btn) {
        ctx.on(btn, 'click', function () {
          var v = parseInt(btn.getAttribute('data-view'), 10);
          if (!isNaN(v)) setView(v);
        });
      });

      ctx.on(cardCloseBtn, 'click', closeCard);

      ctx.on(grantBtn, 'click', function () {
        if (!selectedCity || grantedMap[selectedCity.id]) return;
        grantedMap[selectedCity.id] = true;
        addGrantedArc(selectedCity.id, true);
        persistGranted();
        renderCard(selectedCity);
        playChime([523.25, 659.25, 783.99, 1046.5], 0.065, 0.55);

        var total = countGranted();
        if (total === 5 || total === 15 || total === 30) {
          ctx.events.emit('desk:notify', {
            title: total + ' wishes granted',
            body: 'Golden wish arcs are lighting up the route to the North Pole.'
          });
        }
      });

      ctx.on(rerollBtn, 'click', function () {
        if (!selectedCity) return;
        rerollCounts[selectedCity.id] = (rerollCounts[selectedCity.id] || 0) + 1;
        renderCard(selectedCity);
        playChime([587.33], 0.04, 0.18);
      });

      ctx.on(randomBtn, 'click', pickRandomWish);

      ctx.on(zoomInBtn, 'click', function () {
        targetRadius = Math.max(2.6, targetRadius - 0.75);
      });

      ctx.on(zoomOutBtn, 'click', function () {
        targetRadius = Math.min(8.2, targetRadius + 0.75);
      });

      ctx.on(window, 'keydown', function (e) {
        if (e.key === 'Escape' && selectedCity) {
          e.preventDefault();
          closeCard();
        }
      });

      /* Pointer drag + raycasting (respects Tier-2 zoom visibility!) */
      var raycaster = new THREE.Raycaster();
      var pointerNDC = new THREE.Vector2();
      var prevX = 0;
      var prevY = 0;
      var movedDist = 0;

      function getTier2Alpha() {
        /* Tier 2 city lights smoothly bloom in as you zoom closer than 4.8 */
        var raw = (4.85 - camRadius) / 1.15;
        return Math.max(0, Math.min(1, raw));
      }

      function updateRaycaster(clientX, clientY) {
        var rect = canvasEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNDC, camera);
        var hits = raycaster.intersectObjects(pinHitMeshes, false);
        if (!hits.length) return null;
        var camDir = camera.position.clone().normalize();
        var t2Visible = getTier2Alpha() > 0.2;
        for (var h = 0; h < hits.length; h++) {
          var city = hits[h].object.userData.city;
          if (city.tier === 2 && !t2Visible && !grantedMap[city.id]) continue;
          var worldPos = new THREE.Vector3();
          hits[h].object.getWorldPosition(worldPos);
          if (worldPos.normalize().dot(camDir) > 0.12) {
            return city;
          }
        }
        return null;
      }

      ctx.on(stageEl, 'pointerdown', function (e) {
        if (e.button !== 0) return;
        isDragging = true;
        targetYaw = null;
        targetPitch = null;
        velYaw = 0;
        velPitch = 0;
        prevX = e.clientX;
        prevY = e.clientY;
        movedDist = 0;
        stageEl.classList.add('is-dragging');
        if (stageEl.setPointerCapture) {
          try { stageEl.setPointerCapture(e.pointerId); } catch (_) {}
        }
      });

      ctx.on(stageEl, 'pointermove', function (e) {
        var rect = canvasEl.getBoundingClientRect();
        if (rect.width && rect.height) {
          ptrTX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          ptrTY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
          var lightVec = new THREE.Vector3(ptrTX, -ptrTY, 0.5).unproject(camera);
          var lightDir = lightVec.sub(camera.position).normalize();
          var lightPos = camera.position.clone().add(lightDir.multiplyScalar(Math.max(1.5, camRadius - GLOBE_RADIUS * 1.4)));
          mouseLight.position.copy(lightPos);
          landDotsMat.uniforms.pointLightPos.value.copy(lightPos);
        }
        if (isDragging) {
          var dx = e.clientX - prevX;
          var dy = e.clientY - prevY;
          prevX = e.clientX;
          prevY = e.clientY;
          movedDist += Math.hypot(dx, dy);
          if (isCover && movedDist > 10) {
            exitCover(1);
            targetRadius = Math.min(targetRadius, 5.25);
          }
          var dragScale = 0.0048 * (camRadius / 5.8);
          camYaw += dx * dragScale;
          camPitch = Math.max(-1.28, Math.min(1.28, camPitch + dy * dragScale));
          velYaw = dx * dragScale * 0.55;
          velPitch = dy * dragScale * 0.55;
          lastInteractionAt = performance.now() / 1000;
          tooltipEl.classList.remove('is-visible');
          return;
        }

        var hitCity = updateRaycaster(e.clientX, e.clientY);
        hoveredCity = hitCity;
        if (hitCity) {
          stageEl.classList.add('is-hovering-pin');
          var statusText = grantedMap[hitCity.id] ? 'Granted' : 'Wish waiting';
          tooltipEl.innerHTML = '';
          tooltipEl.appendChild(document.createTextNode(hitCity.city + ', ' + hitCity.country));
          var badge = document.createElement('span');
          badge.className = 'wg-tooltip-status';
          badge.textContent = statusText;
          tooltipEl.appendChild(badge);
          tooltipEl.style.left = (e.clientX - rect.left) + 'px';
          tooltipEl.style.top = (e.clientY - rect.top) + 'px';
          tooltipEl.classList.add('is-visible');
        } else {
          stageEl.classList.remove('is-hovering-pin');
          tooltipEl.classList.remove('is-visible');
        }
      });

      function endDrag(e) {
        if (!isDragging) return;
        isDragging = false;
        stageEl.classList.remove('is-dragging');
        lastInteractionAt = performance.now() / 1000;
        if (movedDist < 6) {
          var clicked = updateRaycaster(e.clientX, e.clientY);
          if (clicked) selectCity(clicked);
        }
      }

      ctx.on(stageEl, 'pointerup', endDrag);
      ctx.on(stageEl, 'pointercancel', endDrag);

      ctx.on(stageEl, 'wheel', function (e) {
        e.preventDefault();
        if (isCover && Math.abs(e.deltaY) > 6) {
          exitCover(1);
        }
        targetRadius = Math.max(2.6, Math.min(8.2, targetRadius + e.deltaY * 0.0026));
      }, { passive: false });

      /* Resize handling (full screen at any size) */
      ctx.onResize(function (size) {
        var w = Math.max(1, size.width);
        var h = Math.max(1, size.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      });

      /* Main animation loop */
      ctx.frame(function (dt, t) {
        var clampedDt = Math.min(dt, 0.05);
        var nowSec = performance.now() / 1000;

        /* Smooth zoom & gentle pointer parallax */
        camRadius += (targetRadius - camRadius) * Math.min(1, clampedDt * 5.2);
        if (!ctx.env.reducedMotion) {
          ptrX += (ptrTX - ptrX) * Math.min(1, clampedDt * 4.0);
          ptrY += (ptrTY - ptrY) * Math.min(1, clampedDt * 4.0);
        }

        /* Orbit camera: user drag > focus target > gentle auto-rotate when idle */
        if (!isDragging) {
          if (targetYaw !== null && targetPitch !== null) {
            camYaw += (targetYaw - camYaw) * Math.min(1, clampedDt * 4.2);
            camPitch += (targetPitch - camPitch) * Math.min(1, clampedDt * 4.2);
            if (Math.abs(targetYaw - camYaw) < 0.002 && Math.abs(targetPitch - camPitch) < 0.002) {
              targetYaw = null;
              targetPitch = null;
            }
          } else {
            camYaw += velYaw;
            camPitch = Math.max(-1.28, Math.min(1.28, camPitch + velPitch));
            velYaw *= Math.pow(0.08, clampedDt);
            velPitch *= Math.pow(0.08, clampedDt);
            if (Math.abs(velYaw) < 0.0001) velYaw = 0;
            if (Math.abs(velPitch) < 0.0001) velPitch = 0;

            if (autoRotateEnabled && !selectedCity && (nowSec - lastInteractionAt) > 2.2) {
              camYaw -= clampedDt * (isCover ? 0.085 : 0.11);
            }
          }
        }
        updateCameraFromOrbit();

        /* Gentle slow lunar rotation, drifting clouds, dotted shimmer, orbital rings & North Star pulse */
        moonMesh.rotation.y = t * 0.025;
        if (!ctx.env.reducedMotion) {
          cloudMesh.rotation.y = t * 0.008;
          landDotsMat.uniforms.time.value = t;
          orbitRing1.rotation.y = t * 0.045;
          orbitRing2.rotation.y = -t * 0.032;
        }
        auroraMat.uniforms.uTime.value = ctx.env.reducedMotion ? 0 : t;
        var polePulse = 0.30 + 0.055 * Math.sin(t * 2.2);
        poleFlare.scale.set(polePulse, polePulse, 1);
        warmStars.mat.opacity = 0.80 + 0.14 * Math.sin(t * 1.4);
        coolStars.pts.rotation.y = t * 0.004;

        /* Animate city skylines rising out of the planet + city beacons (including Tier-2 zoom bloom!) */
        var t2Alpha = getTier2Alpha();
        for (var c = 0; c < CITIES.length; c++) {
          var cid = CITIES[c].id;
          var vis = cityVisuals[cid];
          var bldg = cityBuildings[cid];
          var isGranted = !!grantedMap[cid];
          var visFactor = (vis.isT2 && !isGranted) ? t2Alpha : 1;
          var isSel = selectedCity && selectedCity.id === cid;
          var isHov = hoveredCity && hoveredCity.id === cid;

          if (bldg) {
            var riseWindow = ctx.env.reducedMotion ? 1 : Math.max(0.88, Math.min(1, 0.88 + (t - bldg.delay) * 0.25));
            var targetSY = visFactor * riseWindow * (isSel ? 1.28 : (isHov ? 1.18 : 1.0));
            bldg.scaleY += (targetSY - bldg.scaleY) * Math.min(1, clampedDt * 8.0);
            bldg.cluster.visible = bldg.scaleY > 0.015;
            if (bldg.cluster.visible) {
              bldg.towerGroup.scale.y = Math.max(0.01, bldg.scaleY);
              bldg.padMat.opacity = (isSel ? 0.72 : (isHov ? 0.54 : (bldg.isT2 ? 0.24 : 0.34))) * visFactor;
            }
          }

          vis.dotMesh.visible = visFactor > 0.02;
          vis.glowSprite.visible = visFactor > 0.02;
          vis.ringMesh.visible = visFactor > 0.05;
          if (visFactor <= 0.02) continue;

          var dotScale = (isSel ? 1.6 : (isHov ? 1.38 : 1.0)) * visFactor;
          vis.dotMesh.scale.setScalar(dotScale);
          vis.dotMat.opacity = visFactor;
          vis.glowMat.opacity = (isGranted ? 0.8 : 0.62) * visFactor;
          var gScale = vis.baseGlow * (isSel ? 1.45 : 1.0) * visFactor;
          vis.glowSprite.scale.set(gScale, gScale, 1);

          var ringCycle = ((t * 0.45 + vis.phase) % 1);
          var ringScale = (0.85 + ringCycle * (isSel ? 2.1 : 1.5)) * (vis.isT2 ? 0.72 : 1.0);
          vis.ringMesh.scale.setScalar(ringScale);
          vis.ringMat.opacity = (1 - ringCycle) * (isSel ? 0.78 : 0.36) * visFactor;
        }

        /* Animate granted golden arcs & traveling sparks */
        for (var a = 0; a < activeArcs.length; a++) {
          var arc = activeArcs[a];
          if (arc.drawProgress < 1) {
            arc.drawProgress = Math.min(1, arc.drawProgress + clampedDt * 1.35);
            arc.geo.setDrawRange(0, Math.floor(arc.drawProgress * arc.totalVerts));
            arc.spark.position.copy(arc.curve.getPoint(arc.drawProgress));
          } else {
            arc.sparkT = (arc.sparkT + clampedDt * 0.26) % 1;
            arc.spark.position.copy(arc.curve.getPoint(arc.sparkT));
          }
        }

        /* Ambient snow particles when weather is snow/blizzard */
        if (snowMat.opacity > 0) {
          var speed = currentWeather === 'blizzard' ? 1.35 : 0.45;
          var drift = currentWeather === 'blizzard' ? 0.9 : 0.15;
          var arr = snowGeo.attributes.position.array;
          for (var p = 0; p < snowCount; p++) {
            arr[p * 3] += clampedDt * drift;
            arr[p * 3 + 1] -= clampedDt * speed;
            if (arr[p * 3 + 1] < -3.5) arr[p * 3 + 1] = 3.5;
            if (arr[p * 3] > 5) arr[p * 3] = -5;
          }
          snowGeo.attributes.position.needsUpdate = true;
        }

        renderer.render(scene, camera);
      });

      /* Complete cleanup on window close / Put down */
      ctx.cleanup(function () {
        root.classList.remove('is-cover', 'has-card');
        activeOscs.forEach(function (osc) {
          try { osc.stop(); } catch (_) {}
        });
        activeOscs.length = 0;
        disposables.geos.forEach(function (g) { g.dispose(); });
        disposables.mats.forEach(function (m) { m.dispose(); });
        disposables.texs.forEach(function (tx) { tx.dispose(); });
        renderer.dispose();
      });
    }
  });
})();
