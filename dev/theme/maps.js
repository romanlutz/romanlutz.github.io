// The atlas and its renderer are loaded only when the travel section is nearby.
(function () {
  var card = document.getElementById('travel-globe');
  if (!card) return;
  var canvas = document.getElementById('globe-canvas');
  var detail = document.getElementById('globe-detail');
  var select = document.getElementById('globe-place');
  var buttons = card.querySelectorAll('[data-globe-view]');
  var config = JSON.parse(card.dataset.globePlaces);
  var worldPlaces = config.find(function (entry) { return entry.mapConfiguration.scope === 'world'; }).mapConfiguration.places;
  var visitedCountries = new Map(worldPlaces.map(function (place) { return [place.name, place.label]; }));
  var visitedStates = new Map(config.filter(function (entry) {
    return entry.mapConfiguration.scope !== 'world';
  }).flatMap(function (entry) {
    return entry.mapConfiguration.places.map(function (place) {
      return [entry.mapConfiguration.scope === 'usa' ? 'US-' + place.name : place.name, place.label];
    });
  }));
  var views = {
    world: { center: [10, 25], scale: 1 },
    USA: { center: [-100, 39], scale: 1.8 },
    CAN: { center: [-105, 57], scale: 1.4 },
    DEU: { center: [10.4, 51], scale: 5 },
    IND: { center: [79, 23], scale: 2.7 },
    MEX: { center: [-102, 24], scale: 2.3 }
  };
  var atlas, projection, path, countryPaths, statePaths, sphere, graticule;
  var view = 'world';
  var selected = null;
  var started = false;
  var libraryPromise;

  function loadLibrary() {
    if (window.d3) return Promise.resolve();
    if (!libraryPromise) {
      libraryPromise = new Promise(function (resolve, reject) {
        var script = document.createElement('script');
        script.src = card.dataset.globeLibrary;
        script.onload = function () {
          if (window.d3) resolve();
          else reject(new Error('Globe renderer did not initialize'));
        };
        script.onerror = function () { script.remove(); reject(new Error('Globe renderer could not be loaded')); };
        document.head.appendChild(script);
      }).catch(function (error) { libraryPromise = null; throw error; });
    }
    return libraryPromise;
  }

  function isVisited(feature) {
    return feature.properties.country
      ? visitedStates.has(feature.properties.id)
      : visitedCountries.has(feature.properties.id);
  }

  function label(feature) {
    return visitedCountries.get(feature.properties.id) || visitedStates.get(feature.properties.id) || feature.properties.name;
  }

  function status(feature) {
    return isVisited(feature) ? 'Visited or passed through' : 'Not marked as visited';
  }

  function updateDetail(feature) {
    detail.replaceChildren();
    var title = document.createElement('strong');
    var text = document.createElement('span');
    title.textContent = feature ? label(feature) : 'The world is yours to explore';
    text.textContent = feature ? status(feature) : 'Pick a place or turn the globe.';
    detail.append(title, text);
  }

  function redraw() {
    sphere.attr('d', path);
    graticule.attr('d', path);
    countryPaths.attr('d', path);
    statePaths.attr('d', path);
  }

  function center(coordinates, scale) {
    projection.rotate([-coordinates[0], -coordinates[1]]).scale(220 * scale);
    redraw();
  }

  function updateStyles() {
    countryPaths.attr('class', function (f) {
      return 'globe-country' + (isVisited(f) ? ' is-visited' : '') +
        (selected === f ? ' is-selected' : '') + (view === f.properties.id ? ' has-states' : '');
    });
    statePaths.attr('class', function (f) {
      return 'globe-state' + (isVisited(f) ? ' is-visited' : '') + (selected === f ? ' is-selected' : '');
    }).style('display', function (f) { return f.properties.country === view ? null : 'none'; });
  }

  function choose(feature) {
    selected = feature;
    select.value = feature ? feature.properties.id : '';
    updateDetail(feature);
    updateStyles();
    if (feature) center(d3.geoCentroid(feature), views[view].scale);
  }

  function setView(next) {
    view = next;
    selected = null;
    buttons.forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.dataset.globeView === view));
    });
    var features = view === 'world' ? atlas.countries.features : atlas.states.features.filter(function (f) {
      return f.properties.country === view;
    });
    select.replaceChildren();
    var prompt = document.createElement('option');
    prompt.value = '';
    prompt.textContent = view === 'world' ? 'Select a country' : 'Select a state or province';
    select.appendChild(prompt);
    features.slice().sort(function (a, b) { return label(a).localeCompare(label(b)); }).forEach(function (feature) {
      var option = document.createElement('option');
      option.value = feature.properties.id;
      option.textContent = label(feature) + (isVisited(feature) ? ' · visited' : '');
      select.appendChild(option);
    });
    updateDetail(null);
    updateStyles();
    center(views[view].center, views[view].scale);
  }

  function render(data) {
    atlas = data;
    canvas.replaceChildren();
    projection = d3.geoOrthographic().translate([250, 250]).clipAngle(90);
    path = d3.geoPath(projection);
    var svg = d3.select(canvas).append('svg')
      .attr('viewBox', '0 0 500 500')
      .attr('role', 'img')
      .attr('aria-label', 'Globe showing places visited or passed through. Use the controls to explore.');
    var defs = svg.append('defs');
    defs.append('clipPath').attr('id', 'globe-window').append('circle')
      .attr('cx', 250).attr('cy', 250).attr('r', 220);
    var ocean = defs.append('radialGradient').attr('id', 'globe-ocean').attr('cx', '35%').attr('cy', '30%');
    ocean.append('stop').attr('offset', '0%').attr('stop-color', '#203a32');
    ocean.append('stop').attr('offset', '75%').attr('stop-color', '#12251f');
    ocean.append('stop').attr('offset', '100%').attr('stop-color', '#091510');
    var surface = svg.append('g').attr('clip-path', 'url(#globe-window)');
    sphere = surface.append('path').datum({ type: 'Sphere' }).attr('class', 'globe-sphere');
    graticule = surface.append('path').datum(d3.geoGraticule10()).attr('class', 'globe-graticule');
    countryPaths = surface.append('g').selectAll('path').data(atlas.countries.features).join('path')
      .on('click', function (event, feature) {
        if (view !== 'world') setView('world');
        choose(feature);
      });
    countryPaths.append('title').text(function (f) { return label(f) + ' — ' + status(f); });
    statePaths = surface.append('g').selectAll('path').data(atlas.states.features).join('path')
      .on('click', function (event, feature) { choose(feature); });
    statePaths.append('title').text(function (f) { return label(f) + ' — ' + status(f); });
    svg.call(d3.drag().on('drag', function (event) {
      var rotate = projection.rotate();
      projection.rotate([rotate[0] + event.dx * 0.35 / views[view].scale,
        Math.max(-90, Math.min(90, rotate[1] - event.dy * 0.35 / views[view].scale))]);
      redraw();
    }));
    select.addEventListener('change', function () {
      var features = view === 'world' ? atlas.countries.features : atlas.states.features.filter(function (f) {
        return f.properties.country === view;
      });
      choose(features.find(function (f) { return f.properties.id === select.value; }) || null);
    });
    buttons.forEach(function (button) {
      button.addEventListener('click', function () { setView(button.dataset.globeView); });
    });
    setView('world');
  }

  function start() {
    if (started) return;
    started = true;
    canvas.setAttribute('aria-busy', 'true');
    canvas.textContent = 'Loading the globe…';
    Promise.all([loadLibrary(), fetch(card.dataset.globeAtlas).then(function (response) {
      if (!response.ok) throw new Error('Atlas request failed: ' + response.status);
      return response.json();
    })]).then(function (results) {
      render(results[1]);
    }).catch(function (error) {
      console.error('Unable to load the travel globe:', error);
      canvas.textContent = 'The globe could not be loaded. The place lists are still available below. ';
      var retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'map-retry';
      retry.textContent = 'Retry globe';
      retry.addEventListener('click', function () { started = false; start(); });
      canvas.appendChild(retry);
    }).finally(function () { canvas.setAttribute('aria-busy', 'false'); });
  }

  card.hidden = false;
  if ('IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      if (entries.some(function (entry) { return entry.isIntersecting; })) {
        observer.disconnect();
        start();
      }
    }, { rootMargin: '300px' });
    observer.observe(card);
  } else start();
})();
