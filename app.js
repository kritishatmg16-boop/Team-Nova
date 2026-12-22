
const DEFAULT_LOCATION = {
  name: "Kathmandu, Nepal",
  latitude: 27.7172,
  longitude: 85.3240
};

let currentLocation = DEFAULT_LOCATION;

const $ = id => document.getElementById(id);

const weatherDescriptions = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Depositing rime fog",
  51: "Light drizzle",
  53: "Drizzle",
  55: "Dense drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  71: "Slight snow",
  73: "Moderate snow",
  75: "Heavy snow",
  80: "Rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  95: "Thunderstorm",
  96: "Thunderstorm with hail",
  99: "Severe thunderstorm"
};

function setText(id, value) {
  $(id).textContent = value;
}

function showError(message) {
  setText("error", message);
  $("error").classList.remove("hidden");
}

function clearError() {
  $("error").classList.add("hidden");
}

function aqiLabel(value) {
  if (value <= 50) return "Good";
  if (value <= 100) return "Moderate";
  if (value <= 150) return "Unhealthy for sensitive groups";
  if (value <= 200) return "Unhealthy";
  if (value <= 300) return "Very unhealthy";
  return "Hazardous";
}

async function getJSON(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("Unable to retrieve provider data");
  }

  return response.json();
}

// Search for locations worldwide

async function searchLocation(query) {
  const url =
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=en&format=json`;

  const data = await getJSON(url);

  return data.results || [];
}

// Load weather and air-quality data

async function loadConditions(location) {
  clearError();

  setText("updated", "Updating provider data...");
  setText("forecast", "Loading forecast...");

  const latitude = location.latitude;
  const longitude = location.longitude;

  const weatherURL =
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m&daily=precipitation_sum,weather_code,temperature_2m_max,temperature_2m_min&forecast_days=5&timezone=auto`;

  const airURL =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latitude}&longitude=${longitude}&current=us_aqi,pm2_5,pm10&timezone=auto`;

  try {
    const [weather, air] = await Promise.all([
      getJSON(weatherURL),
      getJSON(airURL)
    ]);

    const c = weather.current;

    setText("temperature",
      `${Math.round(c.temperature_2m)}°`);

    setText("weather-description",
      weatherDescriptions[c.weather_code] || "Conditions reported");

    setText("feels-like",
      `${Math.round(c.apparent_temperature)}°`);

    setText("humidity",
      `${c.relative_humidity_2m}%`);

    setText("rain",
      Number(c.precipitation).toFixed(1));

    setText("wind",
      `${Math.round(c.wind_speed_10m)} km/h`);

    // Air quality

    const a = air.current || {};

    if (Number.isFinite(a.us_aqi)) {
      setText("aqi", Math.round(a.us_aqi));
      setText("aqi-label", aqiLabel(a.us_aqi));
    } else {
      setText("aqi", "--");
      setText("aqi-label", "Air quality unavailable");
    }

    setText("pm25",
      Number.isFinite(a.pm2_5)
        ? `${a.pm2_5.toFixed(1)} µg/m³`
        : "-- µg/m³");

    setText("pm10",
      Number.isFinite(a.pm10)
        ? `${a.pm10.toFixed(1)} µg/m³`
        : "-- µg/m³");

    // Five-day rainfall

    const days = weather.daily;

    const totalRain = days.precipitation_sum
      .reduce((sum, value) => sum + value, 0);

    setText("rain-total",
      `${totalRain.toFixed(1)} mm`);

    renderForecast(days);

    renderGuidance(c, a, totalRain);

    setText("updated",
      `Updated ${new Date().toLocaleTimeString()} · Open-Meteo`);

  } catch (error) {
    console.error(error);

    showError(
      "Unable to retrieve all live conditions. Check your internet connection."
    );

    setText("updated", "Provider data unavailable");

    setText("insight-title", "Data currently unavailable");

    setText("insight-text",
      "Check official local weather, air-quality and emergency information.");
  }
}

// Display forecast

function renderForecast(daily) {
  const root = $("forecast");

  root.replaceChildren();

  daily.time.forEach((date, index) => {
    const row = document.createElement("div");

    row.className = "forecast-row";

    const day = document.createElement("b");

    day.textContent = new Date(
      `${date}T12:00:00`
    ).toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric"
    });

    const condition = document.createElement("span");

    condition.textContent =
      weatherDescriptions[daily.weather_code[index]] || "—";

    const temperatures = document.createElement("strong");

    temperatures.textContent =
      `${Math.round(daily.temperature_2m_max[index])}° / ${Math.round(daily.temperature_2m_min[index])}°`;

    row.append(day, condition, temperatures);

    root.append(row);
  });
}

// Transparent rule-based climate guidance

function renderGuidance(current, air, fiveDayRain) {
  const messages = [];

  if (fiveDayRain >= 80) {
    messages.push(
      "The provider forecast indicates a high five-day rainfall total. Check official local rainfall and flood advisories."
    );
  } else if (fiveDayRain >= 30) {
    messages.push(
      "Rain is forecast over the coming days. Review household flood preparedness and monitor official weather updates."
    );
  }

  if (current.wind_speed_10m >= 40) {
    messages.push(
      "Strong winds are being reported. Secure loose outdoor objects and follow local weather advice."
    );
  }

  if (Number.isFinite(air.us_aqi) && air.us_aqi > 100) {
    messages.push(
      `Reported US AQI is ${Math.round(air.us_aqi)} (${aqiLabel(air.us_aqi)}). Consider reducing prolonged outdoor exertion.`
    );
  }

  if (current.temperature_2m >= 35) {
    messages.push(
      "High temperatures are being reported. Drink water and reduce strenuous activity during the hottest hours."
    );
  }

  if (messages.length === 0) {
    messages.push(
      "No threshold in FloodBridge's simple guidance rules was triggered by available readings. This does not mean there is no hazard. Continue checking official warnings."
    );
  }

  setText("insight-title",
    "A simple reading of current conditions");

  setText("insight-text",
    messages.join(" "));
}

// Search form

$("search-form").addEventListener("submit", async event => {
  event.preventDefault();

  const query = $("location-input").value.trim();

  if (!query) return;

  setText("search-message", "Searching locations...");

  try {
    const results = await searchLocation(query);

    if (!results.length) {
      setText("search-message",
        "No matching location found.");
      return;
    }

    const chosen = results[0];

    currentLocation = {
      name: [
        chosen.name,
        chosen.admin1,
        chosen.country
      ].filter(Boolean).join(", "),

      latitude: chosen.latitude,
      longitude: chosen.longitude
    };

    setText("place-name", currentLocation.name);

    setText("coordinates",
      `${Math.abs(chosen.latitude).toFixed(4)}° ${chosen.latitude >= 0 ? "N" : "S"} · ${Math.abs(chosen.longitude).toFixed(4)}° ${chosen.longitude >= 0 ? "E" : "W"}`);

    setText("search-message",
      `Showing conditions for ${currentLocation.name}.`);

    await loadConditions(currentLocation);

  } catch (error) {
    console.error(error);

    setText("search-message",
      "Location search failed. Try again.");
  }
});

// Start website with Kathmandu

loadConditions(currentLocation);
