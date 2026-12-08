/* The house and sleigh team share the globe's lights and use the same matte materials. */
function createSantaTrackerModels(ink) {
  const sphere = new THREE.SphereGeometry(1, 14, 9);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 8);
  const yAxis = new THREE.Vector3(0, 1, 0);
  const matte = (color, roughness = 0.88) => new THREE.MeshStandardMaterial({ color, roughness });
  const material = {
    coat: matte(ink.coat), shadow: matte(ink['coat-shadow']), skin: matte(ink.skin),
    fur: matte(ink.fur), hide: matte(ink.deer), leather: matte(ink.leather),
    wood: matte(ink.house), timber: matte(ink.timber), roof: matte(ink.roof), stone: matte(ink.stone), ice: matte(ink.ice),
    brass: new THREE.MeshStandardMaterial({ color: ink.gold, roughness: 0.62, metalness: 0.35 }),
    window: new THREE.MeshStandardMaterial({ color: ink.gold, emissive: ink.gold, emissiveIntensity: 0.34, roughness: 0.7 })
  };

  function mesh(parent, geometry, finish, position, scale = [1, 1, 1]) {
    const object = new THREE.Mesh(geometry, finish);
    object.position.set(...position);
    object.scale.set(...scale);
    parent.add(object);
    return object;
  }

  function beam(parent, finish, from, to, radius) {
    const point = new THREE.Vector3(...from);
    const vector = new THREE.Vector3(...to).sub(point);
    const length = vector.length();
    point.addScaledVector(vector, 0.5);
    const object = mesh(parent, cylinder, finish, point.toArray(), [radius, length, radius]);
    object.quaternion.setFromUnitVectors(yAxis, vector.normalize());
    return object;
  }

  function profile(points, length, bevel = 0) {
    const outline = new THREE.Shape();
    outline.moveTo(...points[0]);
    for (const point of points.slice(1)) outline.lineTo(...point);
    outline.closePath();
    const result = new THREE.ExtrudeGeometry(outline, {
      depth: length, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1
    });
    result.translate(0, 0, -length / 2);
    return result;
  }

  function makeHouse() {
    const house = new THREE.Group();
    house.name = 'North Pole cabin';
    mesh(house, new THREE.CylinderGeometry(1.34, 1.43, 0.07, 10), material.ice, [0.02, 0.013, 0.02], [1, 1, 0.87]).rotation.y = 0.13;
    mesh(house, box, material.stone, [0, 0.045, 0], [1.95, 0.09, 1.38]);
    mesh(house, box, material.wood, [0, 0.483, 0], [1.8, 0.78, 1.24]);
    for (let row = 0; row < 6; row++) {
      const y = 0.14 + row * 0.124;
      for (const side of [-1, 1]) {
        mesh(house, box, material.timber, [0, y, side * 0.624], [1.8, 0.02, 0.024]);
        mesh(house, box, material.timber, [side * 0.904, y, 0], [0.02, 0.02, 1.24]);
      }
    }
    mesh(house, profile([[-0.9, 0.87], [0, 1.44], [0.9, 0.87]], 1.24), material.wood, [0, 0, 0]);
    for (const side of [-1, 1]) {
      const roof = mesh(house, box, material.roof, [side * 0.49, 1.2, 0], [1.15, 0.10, 1.51]);
      roof.rotation.z = -side * 0.57;
      const snow = mesh(house, box, material.fur, [side * (0.49 + 0.063 * Math.sin(0.57)), 1.2 + 0.063 * Math.cos(0.57), -0.11], [0.99, 0.025, 1.22]);
      snow.rotation.z = roof.rotation.z;
    }
    mesh(house, box, material.stone, [0.49, 1.43, -0.34], [0.23, 0.55, 0.19]);
    mesh(house, box, material.roof, [0.49, 1.71, -0.34], [0.28, 0.045, 0.24]);
    mesh(house, box, material.timber, [0, 0.37, 0.639], [0.39, 0.55, 0.065]);
    mesh(house, box, material.stone, [0, 0.095, 0.73], [0.50, 0.09, 0.24]);
    for (const x of [-0.57, 0.57]) {
      mesh(house, box, material.timber, [x, 0.53, 0.648], [0.38, 0.29, 0.055]);
      mesh(house, box, material.window, [x, 0.53, 0.68], [0.29, 0.20, 0.018]);
      mesh(house, box, material.timber, [x, 0.53, 0.694], [0.022, 0.20, 0.016]);
      mesh(house, box, material.timber, [x, 0.53, 0.694], [0.29, 0.023, 0.016]);
    }
    return house;
  }

  function makeSanta(team) {
    const rider = new THREE.Group();
    rider.position.set(-0.14, 0.29, 0);
    team.add(rider);
    mesh(rider, sphere, material.coat, [-0.08, 0.49, 0], [0.26, 0.34, 0.23]).rotation.z = 0.12;
    mesh(rider, sphere, material.leather, [-0.045, 0.37, 0], [0.252, 0.054, 0.231]);
    for (const side of [-1, 1]) {
      beam(rider, material.shadow, [-0.13, 0.23, side * 0.134], [0.35, 0.225, side * 0.152], 0.125);
      beam(rider, material.leather, [0.34, 0.215, side * 0.145], [0.45, 0.075, side * 0.145], 0.095);
      mesh(rider, sphere, material.leather, [0.49, 0.077, side * 0.145], [0.132, 0.071, 0.089]);
      beam(rider, material.coat, [0.02, 0.63, side * 0.204], [0.29, 0.51, side * 0.262], 0.086);
      beam(rider, material.coat, [0.29, 0.51, side * 0.262], [0.51, 0.575, side * 0.203], 0.066);
      mesh(rider, sphere, material.leather, [0.54, 0.58, side * 0.20], [0.09, 0.045, 0.057]);
    }
    mesh(rider, sphere, material.fur, [-0.01, 0.744, 0], [0.174, 0.055, 0.201]);
    mesh(rider, sphere, material.skin, [-0.012, 0.9, 0], [0.151, 0.186, 0.133]);
    mesh(rider, sphere, material.skin, [0.129, 0.913, 0], [0.052, 0.035, 0.043]);
    mesh(rider, sphere, material.fur, [0.094, 0.804, 0], [0.105, 0.145, 0.119]).rotation.z = -0.21;
    mesh(rider, sphere, material.fur, [-0.035, 1.04, 0], [0.162, 0.043, 0.146]);
    mesh(rider, sphere, material.coat, [-0.084, 1.123, 0], [0.12, 0.135, 0.128]).rotation.z = 0.72;
    mesh(rider, sphere, material.fur, [-0.228, 1.148, 0], [0.043, 0.041, 0.043]);
    mesh(team, sphere, material.timber, [-0.66, 0.55, 0], [0.25, 0.30, 0.28]).rotation.z = -0.28;
  }

  function deer(team, x, z) {
    const animal = new THREE.Group();
    animal.position.set(x, 0.11, z);
    team.add(animal);
    mesh(animal, sphere, material.hide, [0, 0.34, 0], [0.39, 0.145, 0.135]);
    mesh(animal, sphere, material.timber, [0.28, 0.447, 0], [0.15, 0.225, 0.105]).rotation.z = -0.48;
    mesh(animal, sphere, material.hide, [0.47, 0.584, 0], [0.15, 0.087, 0.084]);
    mesh(animal, sphere, material.leather, [0.592, 0.565, 0], [0.078, 0.043, 0.066]);
    beam(animal, material.hide, [-0.32, 0.40, 0], [-0.53, 0.46, 0], 0.043);
    for (const side of [-1, 1]) {
      const legZ = side * 0.108;
      beam(animal, material.hide, [0.20, 0.29, legZ], [0.38, 0.19, legZ], 0.043);
      beam(animal, material.leather, [0.38, 0.19, legZ], [0.53, 0.22, legZ], 0.025);
      beam(animal, material.hide, [-0.24, 0.28, legZ], [-0.36, 0.18, legZ], 0.044);
      beam(animal, material.leather, [-0.36, 0.18, legZ], [-0.52, 0.16, legZ], 0.024);
      const antler = side * 0.08;
      beam(animal, material.fur, [0.38, 0.64, antler], [0.28, 0.82, side * 0.18], 0.017);
      beam(animal, material.fur, [0.30, 0.78, side * 0.16], [0.21, 0.92, side * 0.20], 0.013);
      beam(animal, material.fur, [0.30, 0.78, side * 0.16], [0.43, 0.88, side * 0.21], 0.013);
    }
    beam(animal, material.leather, [0.215, 0.3, -0.136], [0.215, 0.3, 0.136], 0.031);
  }

  function makeTeam() {
    const team = new THREE.Group();
    team.name = 'Santa and four reindeer';
    const side = profile([[-0.91, 0.32], [-0.73, 0.25], [0.79, 0.24], [1.06, 0.40],
      [1.04, 0.64], [0.86, 0.55], [0.11, 0.48], [-0.84, 0.55]], 0.057, 0.021);
    const rearPair = 1.92;
    const frontPair = 3.10;
    mesh(team, box, material.shadow, [0.02, 0.31, 0], [1.66, 0.13, 0.70]);
    for (const direction of [-1, 1]) {
      const z = direction * 0.36;
      mesh(team, side, material.coat, [0, 0, z]);
      const curl = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.98, 0.22, z), new THREE.Vector3(-0.84, 0.12, z),
        new THREE.Vector3(0.73, 0.12, z), new THREE.Vector3(1.14, 0.25, z), new THREE.Vector3(1.20, 0.44, z)
      ]);
      mesh(team, new THREE.TubeGeometry(curl, 18, 0.024, 6, false), material.brass, [0, 0, 0]);
      for (const x of [-0.5, 0.58]) beam(team, material.timber, [x, 0.13, z], [x + 0.06, 0.28, z], 0.033);
      deer(team, rearPair, direction * 0.43);
      deer(team, frontPair, direction * 0.43);
      beam(team, material.leather, [0.42, 0.90, direction * 0.19], [rearPair + 0.18, 0.40, direction * 0.42], 0.015);
      beam(team, material.leather, [rearPair + 0.18, 0.40, direction * 0.42], [frontPair + 0.18, 0.40, direction * 0.42], 0.015);
    }
    makeSanta(team);
    return team;
  }

  return { house: makeHouse(), team: makeTeam() };
}
