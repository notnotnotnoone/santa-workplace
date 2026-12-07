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

  function ensureCaveatFont() {
    if (typeof NOEL_FONTS !== 'object' || !NOEL_FONTS || !NOEL_FONTS.caveat) return;
    if (document.fonts && document.fonts.check('500 20px Caveat')) return;
    try {
      var face = new FontFace('Caveat', 'url(' + NOEL_FONTS.caveat + ') format("woff2")', { weight: '500' });
      face.load().then(function (loaded) { document.fonts.add(loaded); }).catch(function () {});
    } catch (_) {}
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

  NOEL.registerApp({
    id: 'wishlist-globe',
    mount: function (root, ctx) {
      ensureCaveatFont();

      root.innerHTML =
        '<div class="wg-stage">' +
          '<canvas class="wg-canvas"></canvas>' +
        '</div>' +
        '<div class="wg-hud">' +
          '<div class="wg-brand">' +
            '<h1 class="wg-title">Wishlist Globe</h1>' +
            '<span class="wg-counter">' +
              '<span class="wg-counter-dot"></span>' +
              '<span class="wg-counter-text">0 granted</span>' +
            '</span>' +
          '</div>' +
          '<div class="wg-weather-pill">North Pole sky: clear</div>' +
        '</div>' +
        '<div class="wg-tooltip" aria-hidden="true"></div>' +
        '<aside class="wg-card" aria-live="polite">' +
          '<div class="wg-card-top">' +
            '<div>' +
              '<div class="wg-card-place"></div>' +
              '<div class="wg-card-coords"></div>' +
            '</div>' +
            '<button type="button" class="wg-card-close" aria-label="Close wishlist">' +
              '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>' +
            '</button>' +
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
        '</div>';

      var stageEl = root.querySelector('.wg-stage');
      var canvasEl = root.querySelector('.wg-canvas');
      var counterTextEl = root.querySelector('.wg-counter-text');
      var weatherPillEl = root.querySelector('.wg-weather-pill');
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
      var colGlobeBase = ctx.token('--wg-globe-base') || '#091122';
      var colGlobeRim = ctx.token('--wg-globe-rim') || '#1d3566';
      var colDotLand = ctx.token('--wg-dot-land') || '#c2d4ec';
      var colBorderLine = ctx.token('--wg-border-line') || '#4f6c96';
      var colAmber = ctx.token('--wg-amber') || '#f5a623';
      var colGold = ctx.token('--wg-gold') || '#ffd97d';
      var colGoldStrong = ctx.token('--wg-gold-strong') || '#f6b94c';
      var colPoleCore = ctx.token('--wg-pole-core') || '#ffffff';
      var colStarWarm = ctx.token('--wg-star-warm') || '#ffe399';
      var colSleighRed = ctx.token('--wg-sleigh-red') || '#c92a35';
      var colRudolphRed = ctx.token('--wg-rudolph-red') || '#ff2438';
      var colReindeer = ctx.token('--wg-reindeer') || '#9b734e';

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

      /* Lighting for realistic Moon & Santa's sleigh */
      var sunLight = new THREE.DirectionalLight(0xfff6e5, 1.35);
      sunLight.position.set(14, 7, 10);
      scene.add(sunLight);
      scene.add(new THREE.AmbientLight(0x3a4866, 0.55));

      /* Spherical orbiting camera so rotating around Earth reveals the 3D Moon & surrounding warm stars */
      var camYaw = 1.68;       /* Starts looking at the Americas / Atlantic / Europe */
      var camPitch = 0.34;
      var camRadius = 6.0;
      var targetRadius = 6.0;
      var velYaw = 0;
      var velPitch = 0;
      var targetYaw = null;
      var targetPitch = null;
      var isDragging = false;
      var lastInteractionAt = -10;
      var autoRotateEnabled = !ctx.env.reducedMotion;
      var selectedCity = null;
      var hoveredCity = null;

      function updateCameraFromOrbit() {
        var cp = Math.cos(camPitch);
        camera.position.set(
          camRadius * cp * Math.cos(camYaw),
          camRadius * Math.sin(camPitch),
          camRadius * cp * Math.sin(camYaw)
        );
        camera.lookAt(0, 0, 0);
      }
      updateCameraFromOrbit();

      var globeGroup = new THREE.Group();
      scene.add(globeGroup);

      /* Restrained warm-yellow stars scattered in 360-degree black space (not overcrowded) */
      var dotTex = trackTex(createGlowTexture('#ffffff'));
      var warmStarTex = trackTex(createGlowTexture(colStarWarm));
      var starCount = 240;
      var starPos = new Float32Array(starCount * 3);
      var starSeed = 1337;
      function starRnd() { starSeed = (starSeed * 16807) % 2147483647; return (starSeed - 1) / 2147483646; }
      for (var s = 0; s < starCount; s++) {
        var sr = 22 + starRnd() * 32;
        var st = starRnd() * Math.PI * 2;
        var sp = Math.acos(2 * starRnd() - 1);
        starPos[s * 3] = sr * Math.sin(sp) * Math.cos(st);
        starPos[s * 3 + 1] = sr * Math.cos(sp);
        starPos[s * 3 + 2] = sr * Math.sin(sp) * Math.sin(st);
      }
      var starGeo = trackGeo(new THREE.BufferGeometry());
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
      var starMat = trackMat(new THREE.PointsMaterial({
        color: new THREE.Color(colStarWarm),
        map: warmStarTex,
        size: 0.34,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        sizeAttenuation: true
      }));
      scene.add(new THREE.Points(starGeo, starMat));

      /* Realistic 3D Moon positioned in space so rotating to the right angle brings it into view */
      var moonTex = trackTex(createMoonTexture());
      var moonGeo = trackGeo(new THREE.SphereGeometry(0.68, 40, 40));
      var moonMat = trackMat(new THREE.MeshStandardMaterial({
        map: moonTex,
        roughness: 0.94,
        metalness: 0.02
      }));
      var moonMesh = new THREE.Mesh(moonGeo, moonMat);
      moonMesh.position.set(-7.4, 2.3, -6.2);
      scene.add(moonMesh);

      var moonHaloMat = trackMat(new THREE.SpriteMaterial({
        map: trackTex(createGlowTexture('#e8e2cc')),
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      var moonHalo = new THREE.Sprite(moonHaloMat);
      moonHalo.position.copy(moonMesh.position);
      moonHalo.scale.set(2.3, 2.3, 1);
      scene.add(moonHalo);

      /* Solid dark midnight-navy core sphere with subtle realistic spherical shading (darker, not bright blue) */
      var coreGeo = trackGeo(new THREE.SphereGeometry(GLOBE_RADIUS * 0.994, 72, 72));
      var coreMat = trackMat(new THREE.ShaderMaterial({
        uniforms: {
          uBase: { value: new THREE.Color(colGlobeBase) },
          uRim: { value: new THREE.Color(colGlobeRim) }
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
          'uniform vec3 uBase;',
          'uniform vec3 uRim;',
          'varying vec3 vNormal;',
          'varying vec3 vViewDir;',
          'void main() {',
          '  float ndv = max(0.0, dot(vNormal, vViewDir));',
          '  float centerLift = pow(ndv, 0.7) * 0.45 + 0.55;',
          '  float rim = pow(1.0 - ndv, 3.6);',
          '  vec3 col = uBase * centerLift + uRim * rim * 0.55;',
          '  gl_FragColor = vec4(col, 1.0);',
          '}'
        ].join('\n')
      }));
      globeGroup.add(new THREE.Mesh(coreGeo, coreMat));

      /* Subtle thin dark-cobalt outer atmospheric rim */
      var atmosGeo = trackGeo(new THREE.SphereGeometry(GLOBE_RADIUS * 1.045, 64, 64));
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
          '  float rim = pow(1.0 - max(0.0, dot(vNormal, vViewDir)), 4.2);',
          '  gl_FragColor = vec4(uColor, rim * 0.28);',
          '}'
        ].join('\n'),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      globeGroup.add(new THREE.Mesh(atmosGeo, atmosMat));

      /* High-density dotted-matrix continents & islands (30,000 Fibonacci samples -> solid, crisp Earth) */
      var totalSamples = 30000;
      var goldenAngle = Math.PI * (3 - Math.sqrt(5));
      var landPoints = [];
      for (var i = 0; i < totalSamples; i++) {
        var y = 1 - (i / (totalSamples - 1)) * 2;
        var radAtY = Math.sqrt(Math.max(0, 1 - y * y));
        var theta = goldenAngle * i;
        var x = Math.cos(theta) * radAtY;
        var z = Math.sin(theta) * radAtY;
        var lat = Math.asin(y) * 180 / Math.PI;
        var lon = Math.atan2(z, -x) * 180 / Math.PI - 180;
        if (lon < -180) lon += 360;
        if (lon > 180) lon -= 360;
        if (isLand(lon, lat)) {
          landPoints.push(
            x * GLOBE_RADIUS * 1.003,
            y * GLOBE_RADIUS * 1.003,
            z * GLOBE_RADIUS * 1.003
          );
        }
      }

      var landGeo = trackGeo(new THREE.BufferGeometry());
      landGeo.setAttribute('position', new THREE.Float32BufferAttribute(landPoints, 3));
      var landMat = trackMat(new THREE.PointsMaterial({
        color: new THREE.Color(colDotLand),
        size: 0.028,
        map: dotTex,
        transparent: true,
        opacity: 0.94,
        alphaTest: 0.08,
        depthWrite: false
      }));
      globeGroup.add(new THREE.Points(landGeo, landMat));

      /* Subtle country border lines (USA/Mexico, USA/Canada, Europe, Asia, South America, Africa) */
      var borderMat = trackMat(new THREE.LineBasicMaterial({
        color: new THREE.Color(colBorderLine),
        transparent: true,
        opacity: 0.34
      }));
      COUNTRY_BORDERS.forEach(function (linePts) {
        var vecs = [];
        for (var j = 0; j < linePts.length - 1; j++) {
          var a = linePts[j];
          var b = linePts[j + 1];
          var steps = 6;
          for (var stp = 0; stp <= steps; stp++) {
            var frac = stp / steps;
            var lon = a[0] + (b[0] - a[0]) * frac;
            var lat = a[1] + (b[1] - a[1]) * frac;
            vecs.push(latLonToVec3(lat, lon, GLOBE_RADIUS * 1.0045));
          }
        }
        var bGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(vecs));
        globeGroup.add(new THREE.Line(bGeo, borderMat));
      });

      /* Clean North Pole destination dot (no Christmas lights cluster at the top) */
      var northPolePos = latLonToVec3(NORTH_POLE.lat, NORTH_POLE.lon, GLOBE_RADIUS * 1.008);
      var poleCoreGeo = trackGeo(new THREE.SphereGeometry(0.032, 16, 16));
      var poleCoreMat = trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color(colPoleCore) }));
      var poleCoreMesh = new THREE.Mesh(poleCoreGeo, poleCoreMat);
      poleCoreMesh.position.copy(northPolePos);
      globeGroup.add(poleCoreMesh);

      /* Flying Santa's Sleigh & Reindeer with Rudolph in front (bright glowing red nose!) */
      var santaGroup = new THREE.Group();
      santaGroup.scale.setScalar(1.45);
      scene.add(santaGroup);

      var sleighRedMat = trackMat(new THREE.MeshStandardMaterial({ color: new THREE.Color(colSleighRed), roughness: 0.4 }));
      var goldRunnerMat = trackMat(new THREE.MeshStandardMaterial({ color: new THREE.Color(colGold), roughness: 0.3, metalness: 0.6 }));
      var whiteTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: new THREE.Color(colPoleCore), roughness: 0.7 }));
      var sackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7b4c2e, roughness: 0.85 }));
      var reindeerMat = trackMat(new THREE.MeshStandardMaterial({ color: new THREE.Color(colReindeer), roughness: 0.75 }));
      var rudolphNoseMat = trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color(colRudolphRed) }));

      /* Sleigh body + runners + Santa + gift sack (facing +Z forward) */
      var sleighBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.052, 0.032, 0.095)), sleighRedMat);
      sleighBody.position.set(0, 0.012, -0.04);
      santaGroup.add(sleighBody);

      var runnerGeo = trackGeo(new THREE.BoxGeometry(0.006, 0.006, 0.12));
      var runnerL = new THREE.Mesh(runnerGeo, goldRunnerMat);
      runnerL.position.set(-0.024, -0.008, -0.038);
      var runnerR = new THREE.Mesh(runnerGeo, goldRunnerMat);
      runnerR.position.set(0.024, -0.008, -0.038);
      santaGroup.add(runnerL, runnerR);

      var santaTorso = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.019, 10, 10)), sleighRedMat);
      santaTorso.position.set(0, 0.036, -0.022);
      var santaHead = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.012, 10, 10)), whiteTrimMat);
      santaHead.position.set(0, 0.056, -0.02);
      var giftSack = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.024, 10, 10)), sackMat);
      giftSack.position.set(0, 0.036, -0.064);
      santaGroup.add(santaTorso, santaHead, giftSack);

      /* 2 pairs of reindeer + Rudolph leading in front */
      var deerBodyGeo = trackGeo(new THREE.BoxGeometry(0.015, 0.014, 0.034));
      var deerHeadGeo = trackGeo(new THREE.BoxGeometry(0.01, 0.012, 0.014));
      var deerPositions = [
        [-0.022, 0.008, 0.06], [0.022, 0.008, 0.06],
        [-0.02, 0.01, 0.125], [0.02, 0.01, 0.125],
        [0, 0.012, 0.195] /* Rudolph in front! */
      ];
      var rudolphHalo = null;
      deerPositions.forEach(function (dp, idx) {
        var deer = new THREE.Group();
        deer.position.set(dp[0], dp[1], dp[2]);
        var dBody = new THREE.Mesh(deerBodyGeo, reindeerMat);
        var dHead = new THREE.Mesh(deerHeadGeo, reindeerMat);
        dHead.position.set(0, 0.012, 0.018);
        deer.add(dBody, dHead);

        if (idx === deerPositions.length - 1) {
          /* Rudolph's unmistakably bright glowing red nose */
          var nose = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.009, 10, 10)), rudolphNoseMat);
          nose.position.set(0, 0.012, 0.028);
          deer.add(nose);

          var rHaloMat = trackMat(new THREE.SpriteMaterial({
            map: trackTex(createGlowTexture(colRudolphRed)),
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          }));
          rudolphHalo = new THREE.Sprite(rHaloMat);
          rudolphHalo.position.set(0, 0.012, 0.032);
          rudolphHalo.scale.set(0.14, 0.14, 1);
          deer.add(rudolphHalo);
        }
        santaGroup.add(deer);
      });

      /* Delicate golden reins from sleigh to Rudolph */
      var reinMat = trackMat(new THREE.LineBasicMaterial({
        color: new THREE.Color(colGold),
        transparent: true,
        opacity: 0.65
      }));
      var reinL = new THREE.Line(trackGeo(new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-0.018, 0.026, -0.01),
        new THREE.Vector3(-0.022, 0.014, 0.06),
        new THREE.Vector3(-0.02, 0.016, 0.125),
        new THREE.Vector3(0, 0.018, 0.195)
      ])), reinMat);
      var reinR = new THREE.Line(trackGeo(new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0.018, 0.026, -0.01),
        new THREE.Vector3(0.022, 0.014, 0.06),
        new THREE.Vector3(0.02, 0.016, 0.125),
        new THREE.Vector3(0, 0.018, 0.195)
      ])), reinMat);
      santaGroup.add(reinL, reinR);

      /* Subtle golden stardust trail behind Santa's sleigh */
      var trailCount = 26;
      var trailPositions = new Float32Array(trailCount * 3);
      var trailGeo = trackGeo(new THREE.BufferGeometry());
      trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
      var trailMat = trackMat(new THREE.PointsMaterial({
        color: new THREE.Color(colGold),
        map: dotTex,
        size: 0.032,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      scene.add(new THREE.Points(trailGeo, trailMat));

      function santaOrbitPoint(angle) {
        var r = GLOBE_RADIUS + 0.25;
        var lat = Math.sin(angle * 1.0) * 52 * Math.PI / 180;
        var lon = angle * 1.0;
        return new THREE.Vector3(
          r * Math.cos(lat) * Math.cos(lon),
          r * Math.sin(lat),
          r * Math.cos(lat) * Math.sin(lon)
        );
      }

      /* City wish lights (Tier 1 always visible; Tier 2 blooms into view when you zoom in!) */
      var pinHitMeshes = [];
      var cityVisuals = {};
      var tier1DotGeo = trackGeo(new THREE.SphereGeometry(0.018, 12, 12));
      var tier2DotGeo = trackGeo(new THREE.SphereGeometry(0.013, 10, 10));
      var tier1HitGeo = trackGeo(new THREE.SphereGeometry(0.08, 10, 10));
      var tier2HitGeo = trackGeo(new THREE.SphereGeometry(0.055, 8, 8));
      var ringGeo = trackGeo(new THREE.RingGeometry(0.034, 0.042, 24));
      var hitInvisibleMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
      var amberGlowTex = trackTex(createGlowTexture(colAmber));
      var goldGlowTex = trackTex(createGlowTexture(colGold));

      CITIES.forEach(function (city, idx) {
        var pos = latLonToVec3(city.lat, city.lon, GLOBE_RADIUS * 1.008);
        var isGranted = !!grantedMap[city.id];
        var isT2 = city.tier === 2;

        var dotMat = trackMat(new THREE.MeshBasicMaterial({
          color: new THREE.Color(isGranted ? colGold : colAmber),
          transparent: true,
          opacity: isT2 ? 0 : 1
        }));
        var dotMesh = new THREE.Mesh(isT2 ? tier2DotGeo : tier1DotGeo, dotMat);
        dotMesh.position.copy(pos);
        globeGroup.add(dotMesh);

        var glowMat = trackMat(new THREE.SpriteMaterial({
          map: isGranted ? goldGlowTex : amberGlowTex,
          transparent: true,
          opacity: isT2 ? 0 : (isGranted ? 0.78 : 0.62),
          blending: THREE.AdditiveBlending,
          depthWrite: false
        }));
        var glowSprite = new THREE.Sprite(glowMat);
        glowSprite.position.copy(pos);
        var baseGlow = isT2 ? 0.085 : 0.12;
        glowSprite.scale.set(baseGlow, baseGlow, 1);
        globeGroup.add(glowSprite);

        var ringMat = trackMat(new THREE.MeshBasicMaterial({
          color: new THREE.Color(isGranted ? colGold : colAmber),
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
          color: new THREE.Color(colGoldStrong),
          transparent: true,
          opacity: 0.78
        }));
        var line = new THREE.Line(arcGeo, arcMat);
        globeGroup.add(line);

        var sparkMat = trackMat(new THREE.MeshBasicMaterial({
          color: new THREE.Color(colPoleCore)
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

        vis.dotMat.color.set(colGold);
        vis.glowMat.map = goldGlowTex;
        vis.ringMat.color.set(colGold);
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
        selectedCity = city;
        focusCity(city, true);
        renderCard(city);
        playChime([523.25, 659.25], 0.05, 0.28);
      }

      function closeCard() {
        selectedCity = null;
        cardEl.classList.remove('is-open');
        lastInteractionAt = performance.now() / 1000;
      }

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

      ctx.on(randomBtn, 'click', function () {
        var ungranted = CITIES.filter(function (c) { return !grantedMap[c.id]; });
        var pool = ungranted.length ? ungranted : CITIES;
        var pick = pool[Math.floor(Math.random() * pool.length)];
        if (pick) selectCity(pick);
      });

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
        if (isDragging) {
          var dx = e.clientX - prevX;
          var dy = e.clientY - prevY;
          prevX = e.clientX;
          prevY = e.clientY;
          movedDist += Math.hypot(dx, dy);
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

        /* Smooth zoom */
        camRadius += (targetRadius - camRadius) * Math.min(1, clampedDt * 8);

        /* Orbit camera: user drag > focus target > gentle auto-rotate when idle */
        if (!isDragging) {
          if (targetYaw !== null && targetPitch !== null) {
            camYaw += (targetYaw - camYaw) * Math.min(1, clampedDt * 5.2);
            camPitch += (targetPitch - camPitch) * Math.min(1, clampedDt * 5.2);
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

            if (autoRotateEnabled && !selectedCity && (nowSec - lastInteractionAt) > 3.2) {
              camYaw -= clampedDt * 0.11;
            }
          }
        }
        updateCameraFromOrbit();

        /* Gentle slow lunar rotation */
        moonMesh.rotation.y = t * 0.025;

        /* Animate Santa's sleigh + Rudolph flying smoothly around the globe */
        var santaAngle = 1.62 + t * 0.22;
        var santaPos = santaOrbitPoint(santaAngle);
        var santaAhead = santaOrbitPoint(santaAngle + 0.04);
        santaGroup.position.copy(santaPos);
        santaGroup.up.copy(santaPos).normalize();
        santaGroup.lookAt(santaAhead);

        if (rudolphHalo) {
          var nosePulse = 0.125 + 0.045 * Math.sin(t * 6.5);
          rudolphHalo.scale.set(nosePulse, nosePulse, 1);
        }

        /* Update golden stardust trail behind Santa */
        var tArr = trailGeo.attributes.position.array;
        for (var tr = 0; tr < trailCount; tr++) {
          var tp = santaOrbitPoint(santaAngle - 0.025 - tr * 0.013);
          tArr[tr * 3] = tp.x;
          tArr[tr * 3 + 1] = tp.y;
          tArr[tr * 3 + 2] = tp.z;
        }
        trailGeo.attributes.position.needsUpdate = true;

        /* Animate city lights (including Tier-2 zoom bloom!) */
        var t2Alpha = getTier2Alpha();
        for (var c = 0; c < CITIES.length; c++) {
          var cid = CITIES[c].id;
          var vis = cityVisuals[cid];
          var isGranted = !!grantedMap[cid];
          var visFactor = (vis.isT2 && !isGranted) ? t2Alpha : 1;

          vis.dotMesh.visible = visFactor > 0.02;
          vis.glowSprite.visible = visFactor > 0.02;
          vis.ringMesh.visible = visFactor > 0.05;
          if (visFactor <= 0.02) continue;

          var isSel = selectedCity && selectedCity.id === cid;
          var isHov = hoveredCity && hoveredCity.id === cid;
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
