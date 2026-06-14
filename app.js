const api = {
  geocode: "https://geocoding-api.open-meteo.com/v1/search",
  forecast: "https://api.open-meteo.com/v1/forecast",
};

const els = {
  placeName: document.querySelector("#placeName"),
  locationButton: document.querySelector("#locationButton"),
  searchForm: document.querySelector("#searchForm"),
  cityInput: document.querySelector("#cityInput"),
  alert: document.querySelector("#alert"),
  weatherText: document.querySelector("#weatherText"),
  currentTemp: document.querySelector("#currentTemp"),
  feelsLike: document.querySelector("#feelsLike"),
  windSpeed: document.querySelector("#windSpeed"),
  humidity: document.querySelector("#humidity"),
  rainChance: document.querySelector("#rainChance"),
  hourlyList: document.querySelector("#hourlyList"),
  dailyList: document.querySelector("#dailyList"),
  updatedAt: document.querySelector("#updatedAt"),
  unitButtons: document.querySelectorAll("[data-unit]"),
};

const weatherLabels = new Map([
  [0, "Clear sky"],
  [1, "Mainly clear"],
  [2, "Partly cloudy"],
  [3, "Cloudy"],
  [45, "Fog"],
  [48, "Icy fog"],
  [51, "Light drizzle"],
  [53, "Drizzle"],
  [55, "Heavy drizzle"],
  [61, "Light rain"],
  [63, "Rain"],
  [65, "Heavy rain"],
  [71, "Light snow"],
  [73, "Snow"],
  [75, "Heavy snow"],
  [80, "Rain showers"],
  [81, "Showers"],
  [82, "Heavy showers"],
  [95, "Thunderstorm"],
  [96, "Storm with hail"],
  [99, "Severe storm"],
]);

const state = {
  units: "fahrenheit",
  lastPlace: null,
};

function setAlert(message = "") {
  els.alert.textContent = message;
  els.alert.classList.toggle("is-visible", Boolean(message));
}

function setBusy(isBusy) {
  els.locationButton.disabled = isBusy;
  els.searchForm.querySelector("button").disabled = isBusy;
  els.unitButtons.forEach((button) => {
    button.disabled = isBusy;
  });
}

function formatTemp(value) {
  return `${Math.round(value)}\u00b0`;
}

function getWindUnit() {
  return state.units === "fahrenheit" ? "mph" : "kmh";
}

function getWindLabel() {
  return state.units === "fahrenheit" ? "mph" : "km/h";
}

function updateUnitButtons() {
  els.unitButtons.forEach((button) => {
    const isActive = button.dataset.unit === state.units;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
}

function formatHour(iso) {
  return new Intl.DateTimeFormat([], { hour: "numeric" }).format(new Date(iso));
}

function formatDay(iso) {
  return new Intl.DateTimeFormat([], { weekday: "short" }).format(new Date(`${iso}T12:00:00`));
}

function formatDate(iso) {
  return new Intl.DateTimeFormat([], { month: "short", day: "numeric" }).format(new Date(`${iso}T12:00:00`));
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }
  return response.json();
}

function getForecastUrl(latitude, longitude) {
  const params = new URLSearchParams({
    latitude,
    longitude,
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m",
    hourly: "temperature_2m,precipitation_probability,weather_code",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    temperature_unit: state.units,
    wind_speed_unit: getWindUnit(),
    timezone: "auto",
  });
  return `${api.forecast}?${params}`;
}

async function loadWeather(place) {
  setBusy(true);
  setAlert("");
  els.weatherText.textContent = "Loading live data";
  state.lastPlace = place;

  try {
    const data = await fetchJson(getForecastUrl(place.latitude, place.longitude));
    renderWeather(place, data);
    return true;
  } catch (error) {
    setAlert("Could not load weather data. Check your connection and try again.");
    console.error(error);
    return false;
  } finally {
    setBusy(false);
  }
}

function renderWeather(place, data) {
  const current = data.current;
  els.placeName.textContent = [place.name, place.admin1, place.country].filter(Boolean).join(", ");
  els.weatherText.textContent = weatherLabels.get(current.weather_code) || "Current conditions";
  els.currentTemp.textContent = formatTemp(current.temperature_2m);
  els.feelsLike.textContent = `Feels like ${formatTemp(current.apparent_temperature)}`;
  els.windSpeed.textContent = `${Math.round(current.wind_speed_10m)} ${getWindLabel()}`;
  els.humidity.textContent = `${current.relative_humidity_2m}%`;
  els.rainChance.textContent = `${data.daily.precipitation_probability_max[0] ?? 0}%`;
  els.updatedAt.textContent = `Updated ${formatHour(current.time)}`;

  renderHourly(data.hourly);
  renderDaily(data.daily);
}

function renderHourly(hourly) {
  const now = Date.now();
  const startIndex = hourly.time.findIndex((time) => new Date(time).getTime() >= now - 30 * 60 * 1000);
  const safeStart = Math.max(0, startIndex);
  const items = hourly.time.slice(safeStart, safeStart + 12).map((time, index) => {
    const realIndex = safeStart + index;
    const label = weatherLabels.get(hourly.weather_code[realIndex]) || "Weather";
    return `
      <article class="hour-card" title="${label}">
        <span>${index === 0 ? "Now" : formatHour(time)}</span>
        <i class="weather-dot" aria-hidden="true"></i>
        <strong>${formatTemp(hourly.temperature_2m[realIndex])}</strong>
        <small>${hourly.precipitation_probability[realIndex] ?? 0}% rain</small>
      </article>
    `;
  });
  els.hourlyList.innerHTML = items.join("");
}

function renderDaily(daily) {
  const items = daily.time.map((time, index) => {
    const label = weatherLabels.get(daily.weather_code[index]) || "Weather";
    return `
      <article class="day-row">
        <div>
          <div class="day-name">${index === 0 ? "Today" : formatDay(time)}</div>
          <div class="day-date">${formatDate(time)} - ${label}</div>
        </div>
        <div class="temp-range">
          <span>${formatTemp(daily.temperature_2m_max[index])}</span>
          <span>${formatTemp(daily.temperature_2m_min[index])}</span>
        </div>
      </article>
    `;
  });
  els.dailyList.innerHTML = items.join("");
}

async function searchCity(city) {
  const params = new URLSearchParams({
    name: city,
    count: "1",
    language: "en",
    format: "json",
  });
  const result = await fetchJson(`${api.geocode}?${params}`);
  if (!result.results?.length) {
    throw new Error("City not found");
  }
  return result.results[0];
}

function getBrowserPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation is not supported"));
      return;
    }

    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 300000,
    });
  });
}

async function useCurrentLocation() {
  setBusy(true);
  setAlert("");
  els.placeName.textContent = "Detecting location";

  try {
    const position = await getBrowserPosition();
    const { latitude, longitude } = position.coords;
    await loadWeather({
      name: "Current location",
      latitude,
      longitude,
    });
  } catch (error) {
    console.error(error);
    const fallback = {
      name: "New York",
      admin1: "New York",
      country: "United States",
      latitude: 40.7128,
      longitude: -74.006,
    };
    const loaded = await loadWeather(fallback);
    if (loaded) {
      setAlert("Location access was unavailable, so New York is shown. Search any city above.");
    }
  } finally {
    setBusy(false);
  }
}

els.searchForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const city = els.cityInput.value.trim();
  if (!city) {
    return;
  }

  setBusy(true);
  setAlert("");
  try {
    const place = await searchCity(city);
    await loadWeather(place);
    els.cityInput.value = "";
  } catch (error) {
    setAlert("No matching city found. Try a nearby city or include the country.");
    console.error(error);
  } finally {
    setBusy(false);
  }
});

els.locationButton.addEventListener("click", useCurrentLocation);

els.unitButtons.forEach((button) => {
  button.addEventListener("click", async () => {
    const nextUnit = button.dataset.unit;
    if (nextUnit === state.units || !state.lastPlace) {
      return;
    }

    state.units = nextUnit;
    updateUnitButtons();
    await loadWeather(state.lastPlace);
  });
});

updateUnitButtons();
useCurrentLocation();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("service-worker.js").catch((error) => {
    console.info("Service worker registration skipped.", error);
  });
}
