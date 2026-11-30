const bannerUrl = new URL("baniere.jpeg", document.currentScript.src).href;

const release = {
  version: "2.6.2",
  date: "30 novembre 2026",
  changes: [
    "Correction de bug lors de changement de carte (on ne voyait plus la trace)",
  ],
};

const localStorageItemName = "popup-strava-enhanced-maps-" + release.version;

function _defineProperty(obj, key, value) {
  if (key in obj) {
    Object.defineProperty(obj, key, {
      value: value,
      enumerable: true,
      configurable: true,
      writable: true,
    });
  } else {
    obj[key] = value;
  }
  return obj;
}

class EnhancedMaps {
  constructor() {
    _defineProperty(this, "allMaps", [
      {
        id: "geoportail",
        name: "IGN Satellite",
        tileUrl:
          "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image%2Fjpeg&TILEMATRIXSET=PM_0_19&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}",
      },
      {
        id: "ign-classic",
        name: "IGN Classique",
        tileUrl:
          "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image%2Fpng&TILEMATRIXSET=PM_0_19&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}",
      },
      {
        id: "openstreetmap",
        name: "OpenStreetMap",
        tileUrl: "https://a.tile.openstreetmap.org/{z}/{x}/{y}.png",
      },
      {
        id: "opentopomap",
        name: "OpenTopoMap",
        tileUrl: "https://tile.opentopomap.org/{z}/{x}/{y}.png",
      },
      {
        id: "scan25-tour",
        name: "Scan 25 touristique",
        tileUrl:
          "https://data.geopf.fr/private/wmts?apikey=ign_scan_ws&layer=GEOGRAPHICALGRIDSYSTEMS.MAPS.SCAN25TOUR&style=normal&tilematrixset=PM&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image%2Fjpeg&TileMatrix={z}&TileCol={x}&TileRow={y}",
      },
      {
        id: "ign-scan50",
        name: "IGN Scan 50 (1950)",
        tileUrl:
          "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.MAPS.SCAN50.1950&STYLE=normal&FORMAT=image%2Fjpeg&TILEMATRIXSET=PM_3_15&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}",
        opts: { minZoom: 3, maxZoom: 15 },
      },
      {
        id: "ign-rando",
        name: "IGN Randonnée hivernale (overlay)",
        tileUrl:
          "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=TRACES.RANDO.HIVERNALE&STYLE=normal&FORMAT=image%2Fpng&TILEMATRIXSET=PM_6_16&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}",
        opts: { minZoom: 6, maxZoom: 16, sparse: true },
      },
      {
        id: "waymarked-cycling",
        name: "Waymarked Cycling (overlay)",
        tileUrl: "https://tile.waymarkedtrails.org/cycling/{z}/{x}/{y}.png",
      },
      {
        id: "waymarked-hiking",
        name: "Waymarked Hiking (overlay)",
        tileUrl: "https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png",
      },
      {
        id: "cycleosm",
        name: "Cycle OSM",
        tileUrl:
          "https://a.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png",
      },
      {
        id: "cycleosm-lite",
        name: "Cycle OSM Lite",
        tileUrl:
          "https://a.tile-cyclosm.openstreetmap.fr/cyclosm-lite/{z}/{x}/{y}.png",
      },
      {
        id: "swiss-topo",
        name: "Swisstopo",
        tileUrl:
          "https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg",
      },
    ]);

    _defineProperty(this, "reactInstance", void 0);

    _defineProperty(this, "mapInstance", void 0);

    _defineProperty(this, "opacity", +localStorage.getItem("opacity"));

    _defineProperty(
      this,
      "currentStravaFirstMap",
      localStorage.getItem("currentStravaFirstMap"),
    );

    _defineProperty(
      this,
      "currentStravaSecondMap",
      localStorage.getItem("currentStravaSecondMap"),
    );

    _defineProperty(
      this,
      "useExtension",
      localStorage.getItem("useExtension") === "true",
    );

    _defineProperty(this, "originalLayers", []);

    _defineProperty(this, "hiddenBaseCanvases", []);
  }

  findReact(dom) {
    const key = Object.keys(dom).find((key) => key.startsWith("__reactFiber$"));
    return dom[key].return;
  }

  findMapInstance(fiber) {
    // Strava >= 2025: l'instance Mapbox est dans memoizedState (index 1)
    let state = fiber.memoizedState;
    let i = 0;
    while (state) {
      const val = state.memoizedState;
      if (
        val &&
        typeof val.getStyle === "function" &&
        typeof val.addLayer === "function"
      ) {
        return val;
      }
      state = state.next;
      i++;
      if (i > 20) break;
    }
    return null;
  }

  sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async wait(what) {
    for (
      let tries = 0, delay = 100;
      tries < 60;
      ++tries, delay = Math.min(delay * 2, 1000)
    ) {
      const got = what();
      if (got) return got;
      await this.sleep(delay);
    }

    throw new Error(`timeout ${what}`);
  }

  sourceFromLeaflet(l) {
    const s = {
      type: "raster",
      tiles: [l.tileUrl],
      minzoom: l.opts && l.opts.minZoom ? l.opts.minZoom : 0,
      maxzoom:
        l.opts && l.opts.maxNativeZoom
          ? l.opts.maxNativeZoom
          : l.opts && l.opts.maxZoom
            ? l.opts.maxZoom
            : 18,
      tileSize: 256,
      attribution: "",
      // Les couches sparse (ex: TRACES.RANDO.HIVERNALE) retournent 404
      // sur les tuiles vides. On tolère ces erreurs silencieusement.
      ...(l.opts && l.opts.sparse ? { scheme: "xyz" } : {}),
    };
    return s;
  }

  layerFromLeaflet(id, firstOrSecondMap) {
    const l = this.allMaps.find((map) => map.id == id);
    const map = this.mapInstance;
    if (!map.getSource(id)) map.addSource(id, this.sourceFromLeaflet(l));
    if (map.getLayer(firstOrSecondMap)) map.removeLayer(firstOrSecondMap);
    // Insérer avant "background" s'il existe, sinon en dernier
    const layers = map.getStyle().layers;
    const before = layers.find((l) => l.id === "background")?.id ?? undefined;
    map.addLayer(
      {
        id: firstOrSecondMap,
        type: "raster",
        source: id,
      },
      before,
    );
  }

  resetLayers() {
    // The heatmap is rendered on Strava's MRE canvas (separate from this MapLibre
    // overlay). We only remove vector base-map layers present at init time.
    // The "background" layer is intentionally preserved so tiles are inserted below it
    // (before "background") and the overlay stays transparent above them.
    const VECTOR_TYPES = new Set([
      "fill",
      "line",
      "symbol",
      "circle",
      "fill-extrusion",
      "sky",
    ]);
    const originalLayerIds = new Set(this.originalLayers.map((l) => l.id));

    this.mapInstance
      .getStyle()
      .layers.filter(
        (l) => originalLayerIds.has(l.id) && VECTOR_TYPES.has(l.type),
      )
      .map((l) => l.id)
      .filter((id) => this.mapInstance.getLayer(id))
      .forEach((id) => this.mapInstance.removeLayer(id));
  }

  // Returns the outermost ThirdPartyPluginLayer container div.
  // Using partial class match to be robust against CSS module hash changes.
  getPluginContainer() {
    return document.querySelector(
      '[class*="ThirdPartyPluginLayer_thirdPartyPluginLayerContainer"]',
    );
  }

  hideStravaBaseCanvases() {
    this.restoreStravaBaseCanvases();

    const mapRoot = document.querySelector(".mapboxgl-map");
    if (!mapRoot) return;

    const pluginContainer = this.getPluginContainer();
    const pluginCanvases = new Set(
      pluginContainer
        ? Array.from(pluginContainer.querySelectorAll("canvas"))
        : [],
    );
    const nonPluginCanvases = Array.from(
      mapRoot.querySelectorAll("canvas"),
    ).filter((canvas) => !pluginCanvases.has(canvas));

    // Keep the topmost non-plugin canvas visible (route/heatmap overlays).
    // Hide only lower canvases, which correspond to the Strava base map.
    if (nonPluginCanvases.length <= 1) return;

    nonPluginCanvases.slice(0, -1).forEach((canvas) => {
      this.hiddenBaseCanvases.push({
        canvas,
        opacity: canvas.style.opacity,
        visibility: canvas.style.visibility,
      });
      canvas.style.opacity = "0";
      canvas.style.visibility = "hidden";
    });
  }

  restoreStravaBaseCanvases() {
    this.hiddenBaseCanvases.forEach(({ canvas, opacity, visibility }) => {
      canvas.style.opacity = opacity;
      canvas.style.visibility = visibility;
    });
    this.hiddenBaseCanvases = [];
  }

  applyBlendMode() {
    // mix-blend-mode must be on the OUTER container so it blends within the
    // same stacking context as the MRE canvas (sibling below).
    // Applying it on the inner canvas confines blending inside the MapLibre
    // stacking context and never reaches the MRE canvas.
    const container = this.getPluginContainer();
    if (container) {
      container.style.mixBlendMode = "multiply";
    }
    this.hideStravaBaseCanvases();
  }

  removeBlendMode() {
    const container = this.getPluginContainer();
    if (container) {
      container.style.mixBlendMode = "";
    }
    this.restoreStravaBaseCanvases();
  }

  setFirstMap(id) {
    if (!id || !this.allMaps.find((map) => map.id == id)) return;
    localStorage.currentStravaFirstMap = id;
    this.resetLayers();
    this.layerFromLeaflet(id, "primary");
    this.applyBlendMode();
  }

  setSecondMap(id) {
    if (!id || !this.allMaps.find((map) => map.id == id)) return;
    localStorage.currentStravaSecondMap = id;
    this.resetLayers();
    this.layerFromLeaflet(id, "secondary");
    this.applyBlendMode();
    this.onOpacityChange();
  }

  onChangeMap() {
    setTimeout(() => {
      const firstMap = this.getItem("#firstMapSelect").value;
      const secondMap = this.getItem("#secondMapSelect").value;
      if (firstMap) {
        this.setFirstMap(firstMap);

        if (secondMap) {
          this.showItem("#opacity");
          this.setSecondMap(secondMap);
        } else {
          this.hideItem("#opacity");
        }
      } else {
        this.setItem("#secondMapSelect", "");
        this.hideItem("#opacity");
      }
    });
  }

  getItem(selector) {
    return document.querySelector(selector);
  }

  setItem(selector, value) {
    document.querySelector(selector).value = value;
  }

  showItem(selector) {
    document.querySelector(selector).style.display = "block";
  }
  hideItem(selector) {
    document.querySelector(selector).style.display = "none";
  }

  onOpacityChange() {
    let opacityInput = document.querySelector("#opacity input").value;
    let opacity = opacityInput ? parseFloat(opacityInput) : null;
    if (this.getItem("#secondMapSelect").value) {
      if (typeof opacity === "number") {
        this.opacity = opacity / 100;
        localStorage.setItem("opacity", opacity);
        setTimeout(() => {
          this.mapInstance.setPaintProperty(
            "secondary",
            "raster-opacity",
            this.opacity,
          );
        });
        document.getElementById("opacityValue").innerHTML = opacity;
        this.setItem("#opacity input", opacity);
      }
    }
  }

  getFirstMap() {
    return localStorage.currentStravaFirstMap || "";
  }

  getSecondMap() {
    return localStorage.currentStravaSecondMap || "";
  }

  drawUI() {
    const helpBtn = `<button type="button" class="help-btn" title="Aide"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" width="16" height="16"><path d="M7.5 0A7.5 7.5 0 1015 7.5 7.51 7.51 0 007.5 0zm0 14A6.5 6.5 0 1114 7.5 6.5 6.5 0 017.5 14z"></path><path d="M7.5 4a2.14 2.14 0 00-2.07 2h1A1.16 1.16 0 017.5 5a1.16 1.16 0 011.07 1c0 .58-.29.81-.76 1.13A1.39 1.39 0 007 8.25V9h1v-.75A1.55 1.55 0 018.37 8a2.22 2.22 0 001.2-2A2.14 2.14 0 007.5 4z"></path><circle cx="7.5" cy="10.75" r="0.75"></circle></svg></button>`;

    const stravaEnhancedMaps = document.getElementById("strava-enhanced-maps");
    if (stravaEnhancedMaps) {
      stravaEnhancedMaps.remove();
    }

    const containerClassName = document.querySelector(
      "[class^='RoutePreferenceSidebar_section']",
    ).className;
    let node = document.createElement("div");
    node.className = containerClassName;
    node.id = "strava-enhanced-maps";

    const h4className = document.querySelector(
      "[class^='RoutePreferenceSidebar_section'] h4",
    ).className;
    node.innerHTML = `<h4 class="${h4className}" id="strava-enhanced-maps-title">Strava Enhanced Maps ${helpBtn}</h4><div id="mapSelects"></div>`;

    let selectFirstMap = document.createElement("select");
    selectFirstMap.name = "firstMap";
    selectFirstMap.id = "firstMapSelect";
    selectFirstMap.innerHTML = '<option value=""></option>';
    selectFirstMap.addEventListener("change", this.onChangeMap.bind(this));

    let selectSecondMap = document.createElement("select");
    selectSecondMap.name = "secondMap";
    selectSecondMap.id = "secondMapSelect";
    selectSecondMap.innerHTML = '<option value=""></option>';
    selectSecondMap.addEventListener("change", this.onChangeMap.bind(this));

    let resetMap = document.createElement("span");
    resetMap.className = "reset-map";
    resetMap.textContent = "Revenir à la carto originale strava";
    resetMap.addEventListener("click", this.backToOriginalMap.bind(this));

    let useExtension = document.createElement("span");
    useExtension.className = "useExtension";
    useExtension.textContent = "Utiliser de nouveau l'extension";
    useExtension.addEventListener(
      "click",
      function () {
        localStorage.setItem("useExtension", true);
        this.useExtension = true;
        this.init(this);
      }.bind(this),
    );
    document.querySelector("[class^='Sidebar_content']").prepend(node);

    if (!this.useExtension) {
      document.getElementById("strava-enhanced-maps").appendChild(useExtension);
      return;
    }

    let mapSelects = document.getElementById("mapSelects");
    let firstMapDiv = document.createElement("div");
    firstMapDiv.innerHTML = "<span>1<sup>er</sup> plan</span>";
    firstMapDiv.appendChild(selectFirstMap);
    mapSelects.appendChild(firstMapDiv);

    let secondMapDiv = document.createElement("div");
    secondMapDiv.innerHTML = "<span>2<sup>nd</sup> plan</span>";
    secondMapDiv.appendChild(selectSecondMap);
    mapSelects.appendChild(secondMapDiv);

    let opacityInput = document.createElement("input");
    opacityInput.type = "range";
    opacityInput.max = "100";
    opacityInput.value = this.opacity;
    opacityInput.min = "0";
    opacityInput.step = "1";
    opacityInput.className = "slider";
    opacityInput.addEventListener("change", this.onOpacityChange.bind(this));
    let opacityDiv = document.createElement("div");
    opacityDiv.id = "opacity";
    opacityDiv.innerHTML =
      '<span class="label">Opacité (<span id="opacityValue"></span>%)</span><div id="opacitySlider"></div>';
    opacityDiv.querySelector("#opacitySlider").appendChild(opacityInput);

    document.getElementById("strava-enhanced-maps").appendChild(opacityDiv);

    if (this.useExtension) {
      document.getElementById("strava-enhanced-maps").appendChild(resetMap);
    }

    if (!this.currentStravaSecondMap) {
      opacityDiv.style.display = "none";
    }

    this.allMaps.forEach((l) => {
      let optionFirstSelect = document.createElement("option");
      optionFirstSelect.value = l.id;
      optionFirstSelect.textContent = l.name;

      let optionSecondSelect = document.createElement("option");
      optionSecondSelect.value = l.id;
      optionSecondSelect.textContent = l.name;

      if (l.id === this.currentStravaFirstMap) {
        optionFirstSelect.selected = true;
      }

      if (l.id === this.currentStravaSecondMap) {
        optionSecondSelect.selected = true;
      }

      selectFirstMap.appendChild(optionFirstSelect);
      selectSecondMap.appendChild(optionSecondSelect);
    });
  }

  checkLocalStorageValues() {
    if (
      !this.currentStravaFirstMap ||
      this.currentStravaFirstMap == "undefined"
    ) {
      this.currentStravaFirstMap = "ign-topo";
    }

    if (!this.opacity || this.opacity < 0 || this.opacity > 100) {
      this.opacity = 50;
    }

    // N'activer l'extension par défaut que si la clé n'a jamais été définie.
    // Si l'user a explicitement choisi de ne pas l'utiliser, on respecte son choix.
    if (localStorage.getItem("useExtension") === null) {
      localStorage.setItem("useExtension", true);
      this.useExtension = true;
    }
  }

  backToOriginalMap() {
    ["primary", "secondary"].forEach((id) => {
      if (this.mapInstance.getLayer(id)) this.mapInstance.removeLayer(id);
    });
    this.removeBlendMode();
    localStorage.setItem("useExtension", false);
    this.useExtension = false;
    this.drawUI();
  }

  showModal() {
    const modal = new tingle.modal({
      footer: true,
      stickyFooter: false,
      closeMethods: ["overlay", "button"],
    });

    // set content
    modal.setContent(`
      <div>
        <h1>Strava Enhanced Maps ${release.version}</h1>
        <h2>${release.date}</h2>
        <p>Merci d'utiliser Strava Enhanced Maps!
        <br /><br />
        <ul>
          ${release.changes.map((change) => `<li>${change}</li>`).join("")}
        </ul>
        <br />
        Je profite de cette mise à jour pour vous présenter un site que j'ai récemment créé pour immortaliser vos aventures qu'elles soient à vélo, en course à pied ou toute autre activité de plein air. Le site s'appelle <a href="https://finishare.fr?referer=stravaenhancedmaps" target="_blank">FiniShare</a>.<br />
        Avec le code promo <pre style="display:inline; font-weight:bold">STRAVA10</pre> vous bénéficiez de 10% de réduction sur votre première commande.<br />
<br />Voici quelques exemples de réalisation:<br />
<div style="text-align: center;">
  <a href="https://finishare.fr?referer=stravaenhancedmaps" target="_blank">
    <img src="${bannerUrl}" width="600" alt="Exemple de réalisation" style="max-width: 100%; height: auto;" />
  </a>
</div>
        Pour tout soucis ou toute idée, n'hésitez pas à me contacter à l'adresse x.deneux at gmail.com<br /><br />
        Merci et bonnes sorties!
        <br /><br />
        Xavier</p>
      </div>
    `);

    modal.addFooterBtn(
      "Fermer",
      "tingle-btn tingle-btn--pull-right",
      function () {
        modal.close();
      },
    );

    // open modal
    modal.open();
  }

  async init() {
    this.reactInstance = this.findReact(
      document.querySelector(".mapboxgl-map"),
    );
    this.checkLocalStorageValues();

    await this.wait(() => {
      this.mapInstance = this.findMapInstance(this.reactInstance);
      return this.mapInstance;
    });
    this.originalLayers = this.mapInstance.getStyle().layers;
    this.drawUI();

    if (!this.useExtension) {
      return;
    }

    setTimeout(() => {
      this.onChangeMap();
    }, 1000);

    if (!localStorage.getItem(localStorageItemName)) {
      this.showModal();
      localStorage.setItem(localStorageItemName, "true");
    }

    document
      .getElementById("strava-enhanced-maps-title")
      .addEventListener("click", () => {
        this.showModal();
      });
  }
}

let isReady = false;

const waitIsReady = () => {
  setTimeout(function () {
    if (!isReady) {
      if (document.querySelector(".mapboxgl-map")?.children.length >= 1) {
        isReady = true;
        window.enhancedMap = new EnhancedMaps();
        enhancedMap.init();
      } else {
        waitIsReady();
      }
    }
  }, 1000);
};

// Gère la navigation SPA : si l'utilisateur quitte puis revient sur /maps/create
// sans rechargement de page, on réinitialise l'extension
const observer = new MutationObserver(() => {
  const onCreatePage = document.location.href.startsWith(
    "https://www.strava.com/maps/create",
  );
  if (onCreatePage && !document.getElementById("strava-enhanced-maps")) {
    isReady = false;
    waitIsReady();
  }
});
observer.observe(document.querySelector("title") || document.head, {
  subtree: true,
  childList: true,
  characterData: true,
});

waitIsReady();
