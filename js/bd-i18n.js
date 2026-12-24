const STORAGE_KEY = "earthpulse-lang";
const listeners = [];
let lang = "bn";

const STRINGS = {
  bn: {
    page_title: "EarthPulse বাংলাদেশ — দুর্যোগ পর্যবেক্ষণ",
    brand_region: "বাংলাদেশ",
    nav_map: "মানচিত্র",
    nav_outlook: "ঝুঁকি",
    nav_forecast: "পূর্বাভাস",
    nav_rivers: "নদী",
    nav_quakes: "ভূমিকম্প",
    nav_prepare: "প্রস্তুতি",
    nav_world: "বিশ্ব ড্যাশবোর্ড",
    lang_toggle: "English",
    lang_toggle_label: "Switch to English",
    hero_title: "বাংলাদেশের দুর্যোগ পর্যবেক্ষণ",
    hero_sub: "ঘূর্ণিঝড়, বন্যা, বজ্রসহ ঝড়, তাপপ্রবাহ ও ভূমিকম্পের উন্মুক্ত তথ্য এক জায়গায়।",
    loading: "লোড হচ্ছে…",
    updated: "হালনাগাদ: {when}",
    disclaimer_title: "এটি সরকারি সতর্কবার্তা নয়",
    disclaimer_body:
      "এখানকার ঝুঁকি-চিহ্ন আবহাওয়া মডেলের আউটপুট থেকে স্বয়ংক্রিয়ভাবে তৈরি আনুমানিক হিসাব। সংকেত ও সতর্কবার্তার জন্য বাংলাদেশ আবহাওয়া অধিদপ্তর (BMD), বন্যা পূর্বাভাস ও সতর্কীকরণ কেন্দ্র (FFWC) এবং দুর্যোগ ব্যবস্থাপনা অধিদপ্তরের নির্দেশনা মানুন।",
    sample_notice:
      "এটি নমুনা ডেটা। প্রথম স্বয়ংক্রিয় আপডেট চালু হলে এখানে লাইভ তথ্য দেখা যাবে।",
    stale_notice: "কিছু উৎস থেকে নতুন তথ্য আনা যায়নি, তাই এই অংশগুলোতে আগের তথ্য দেখানো হচ্ছে: {sections}।",
    old_notice: "তথ্য কিছুক্ষণ আগের; স্বয়ংক্রিয় আপডেট চলছে কি না GitHub Actions-এ দেখুন।",
    load_error: "তথ্য লোড করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।",
    sec_rivers: "নদী",
    sec_quakes: "ভূমিকম্প",
    sec_forecast: "পূর্বাভাস",
    sec_events: "ঘূর্ণিঝড় ও আঞ্চলিক ঘটনা",

    outlook_title: "আগামী ৩ দিনের ঝুঁকি",
    outlook_sub: "তিনটি আবহাওয়া মডেলের (ECMWF, GFS, ICON) অন্তত দুটি একমত হলেই চিহ্ন দেওয়া হয়",
    agree_label: "{n}/{total} মডেল একমত",
    outlook_none: "মডেল অনুযায়ী আগামী ৩ দিনে কোনো উল্লেখযোগ্য ঝুঁকি দেখা যাচ্ছে না।",
    outlook_from: "{day} থেকে",
    risk_rain: "ভারী বৃষ্টি",
    risk_heat: "তাপপ্রবাহ",
    risk_wind: "দমকা হাওয়া",
    risk_thunder: "বজ্রসহ ঝড়",
    risk_rain_hint: "দৈনিক ৪৪ মিমি বা বেশি",
    risk_heat_hint: "সর্বোচ্চ তাপমাত্রা ৩৬°সে বা বেশি",
    risk_wind_hint: "দমকা হাওয়া ৬২ কিমি/ঘণ্টা বা বেশি",
    risk_thunder_hint: "বজ্রসহ ঝড়ের পূর্বাভাস",
    level_1: "নজরদারি",
    level_2: "উচ্চ ঝুঁকি",
    level_0: "স্বাভাবিক",
    threshold_note:
      "নজরদারি = ৪৪ মিমি বৃষ্টি, ৩৬°সে, ৬২ কিমি/ঘণ্টা দমকা হাওয়া বা বজ্রসহ ঝড়। উচ্চ ঝুঁকি = ৮৯ মিমি, ৩৮°সে, ৮৯ কিমি/ঘণ্টা বা শিলাবৃষ্টিসহ ঝড়। সীমাগুলো BMD-র শ্রেণিবিভাগ থেকে নেওয়া, তবে মডেলের হিসাব ভুল হতে পারে।",

    events_title: "বঙ্গোপসাগর ও আশপাশের ঘটনা",
    events_sub: "GDACS (জাতিসংঘ ও EU-র বৈশ্বিক দুর্যোগ সতর্কীকরণ ব্যবস্থা) থেকে",
    events_none: "এই অঞ্চলে এখন কোনো সক্রিয় ঘূর্ণিঝড়, বন্যা বা আগ্নেয়গিরির ঘটনা নেই।",
    event_TC: "ঘূর্ণিঝড়",
    event_FL: "বন্যা",
    event_VO: "আগ্নেয়গিরি",
    event_WF: "দাবানল",
    event_DR: "খরা",
    alert_Green: "সবুজ",
    alert_Orange: "কমলা",
    alert_Red: "লাল",
    alert_label: "সতর্কতা: {level}",
    km_to_coast: "বাংলাদেশের উপকূল থেকে প্রায় {km} কিমি দূরে",
    affects_bd: "বাংলাদেশ প্রভাবিত হতে পারে",
    event_report: "GDACS প্রতিবেদন",
    events_note:
      "ঘূর্ণিঝড়ের সরকারি সংকেত (১–১০ নম্বর) আবহাওয়া অধিদপ্তর দেয়। এখানকার তথ্য শুধু পরিস্থিতি বোঝার জন্য।",

    map_title: "মানচিত্র",
    map_sub: "বিভাগ, ভূমিকম্প ও আঞ্চলিক ঘটনা",
    map_focus_bd: "বাংলাদেশ",
    map_focus_all: "বঙ্গোপসাগরসহ",
    legend_division: "বিভাগ (রং = ঝুঁকির মাত্রা)",
    legend_quake: "ভূমিকম্প (আকার = মাত্রা)",
    legend_event: "আঞ্চলিক ঘটনা",
    map_aria: "বাংলাদেশের মানচিত্র",

    forecast_title: "বিভাগভিত্তিক ৭ দিনের পূর্বাভাস",
    forecast_sub: "প্রতিটি ঘরে বৃষ্টি (মিমি) ও সর্বোচ্চ তাপমাত্রা (°সে)",
    forecast_col_division: "বিভাগ",
    rain_unit: "মিমি",
    gust_unit: "কিমি/ঘণ্টা",
    forecast_cell_title: "{division}, {day}: বৃষ্টি {rain} মিমি, সর্বোচ্চ {tmax}°সে, দমকা হাওয়া {gust} কিমি/ঘণ্টা",
    forecast_note: "সংখ্যাগুলো ECMWF, GFS ও ICON মডেলের মধ্যমা (Open-Meteo-র মাধ্যমে)। কক্সবাজার বিভাগ নয়, জেলা; ঘূর্ণিঝড়ের সময় সবচেয়ে আগে সেখানে নজর পড়ে।",
    fc_day_today: "আজ",

    rivers_title: "নদীর প্রবাহের পূর্বাভাস",
    rivers_sub: "আগের ৭ দিন ও আগামী ১০ দিন, Copernicus GloFAS মডেল",
    rivers_range: "সম্ভাব্য {low}–{high}",
    rivers_now: "এখন",
    rivers_peak: "সর্বোচ্চ",
    rivers_peak_on: "{day}",
    trend_rising: "বাড়ছে",
    trend_falling: "কমছে",
    trend_steady: "স্থিতিশীল",
    rivers_change: "{pct}% বেশি",
    rivers_note:
      "এটি মডেলের হিসাব করা প্রবাহ (ঘনমিটার/সেকেন্ড), নদীর পানির উচ্চতা বা বিপৎসীমা নয়। ছায়াযুক্ত অংশ হলো GloFAS এনসেম্বলের মাঝের ৫০% সম্ভাবনা। বিপৎসীমার সঙ্গে তুলনা ও বন্যার সরকারি বুলেটিনের জন্য FFWC দেখুন।",
    rivers_chart_aria: "{name}: এখন {now}, আগামী দিনগুলোতে সর্বোচ্চ {peak} ঘনমিটার/সেকেন্ড, প্রবণতা {trend}",
    cumec: "ঘনমিটার/সেকেন্ড",

    quakes_title: "বাংলাদেশ অঞ্চলের ভূমিকম্প",
    quakes_sub: "মাত্রা {mag}+, গত {days} দিন (USGS)",
    quakes_7d: "গত ৭ দিনে",
    quakes_30d: "গত {days} দিনে",
    quakes_strongest: "সবচেয়ে শক্তিশালী",
    quakes_none: "এই সময়ে এই অঞ্চলে নথিভুক্ত কোনো ভূমিকম্প নেই।",
    col_mag: "মাত্রা",
    col_place: "স্থান",
    col_dist: "ঢাকা থেকে দূরত্ব",
    col_depth: "গভীরতা",
    col_time: "সময়",
    km: "কিমি",
    show_more: "আরও দেখুন",
    show_less: "কম দেখুন",
    quakes_note:
      "USGS-এর তথ্য ও স্থানের নাম ইংরেজিতে আসে। ছোট কম্পন সব সময় ধরা পড়ে না।",

    prep_title: "প্রস্তুতি ও করণীয়",
    prep_sub: "দুর্যোগের আগে, সময়ে ও পরে",
    tab_cyclone: "ঘূর্ণিঝড়",
    tab_flood: "বন্যা",
    tab_lightning: "বজ্রপাত",
    tab_heat: "তাপপ্রবাহ",
    tab_quake: "ভূমিকম্প",
    contacts_title: "জরুরি যোগাযোগ",
    contacts_note: "নম্বর বদলাতে পারে; সরকারি ওয়েবসাইটে যাচাই করে নিন।",
    contact_999: "জাতীয় জরুরি সেবা (পুলিশ, ফায়ার সার্ভিস, অ্যাম্বুলেন্স)",
    contact_16163: "ফায়ার সার্ভিস ও সিভিল ডিফেন্স, কেন্দ্রীয় কন্ট্রোল রুম",
    contact_10941: "আবহাওয়া অধিদপ্তরের রেকর্ডকৃত আবহাওয়া ও বন্যার বার্তা (মোবাইল থেকে, কল চার্জ প্রযোজ্য)",
    sources_title: "সরকারি তথ্যসূত্র",
    src_bmd: "আবহাওয়া অধিদপ্তর (BMD)",
    src_ffwc: "বন্যা পূর্বাভাস ও সতর্কীকরণ কেন্দ্র (FFWC)",
    src_ddm: "দুর্যোগ ব্যবস্থাপনা অধিদপ্তর",
    src_cpp: "সাইক্লোন প্রস্তুতি কর্মসূচি (CPP)",

    tips_cyclone: [
      "আবহাওয়া অধিদপ্তরের সংকেত শুনুন এবং স্থানীয় সিপিপি স্বেচ্ছাসেবকদের নির্দেশনা মানুন।",
      "নির্দেশ এলে দেরি না করে নিকটস্থ সাইক্লোন শেল্টারে যান। সঙ্গে নিন শুকনো খাবার, বিশুদ্ধ পানি, ওষুধ, টর্চ ও চার্জ দেওয়া ফোন।",
      "জরুরি কাগজপত্র পানিরোধী ব্যাগে রাখুন।",
      "সংকেত চলাকালে নদী, সাগর বা খোলা নৌকায় যাবেন না। জেলেরা নিরাপদ আশ্রয়ে থাকুন।",
      "ঘরে থাকলে গ্যাস ও বিদ্যুতের লাইন বন্ধ করুন এবং জানালা থেকে দূরে থাকুন।",
      "ঝড়ের মাঝে হঠাৎ শান্ত হলে বের হবেন না। ঝড়ের কেন্দ্র পার হলে উল্টো দিক থেকে আবার প্রচণ্ড বাতাস আসে।",
    ],
    tips_flood: [
      "নদীর পানি বাড়ার খবর পেলে আগেভাগে মূল্যবান জিনিস, কাগজপত্র ও ওষুধ উঁচু জায়গায় তুলুন।",
      "বন্যার পানিতে হাঁটবেন না বা ডুবে যাওয়া সড়কে গাড়ি চালাবেন না। অল্প স্রোতও মানুষকে ফেলে দিতে পারে।",
      "বিদ্যুতের মূল সুইচ বন্ধ করুন এবং পানিতে পড়ে থাকা তার থেকে দূরে থাকুন।",
      "নলকূপ ডুবে গেলে পানি ফুটিয়ে বা বিশুদ্ধকরণ ট্যাবলেট দিয়ে পান করুন। ঘরে খাবার স্যালাইন রাখুন।",
      "গবাদিপশু ও খাদ্য নিরাপদ জায়গায় সরান।",
      "প্রশাসনের নির্দেশ এলে আশ্রয়কেন্দ্রে যান এবং FFWC-র বুলেটিন অনুসরণ করুন।",
    ],
    tips_lightning: [
      "বজ্রসহ ঝড়ের সময় ঘরে বা পাকা ভবনে থাকুন।",
      "খোলা মাঠ, হাওর, পুকুর, নদী ও উঁচু গাছের কাছ থেকে দূরে থাকুন। মাঠে কাজ করলে সঙ্গে সঙ্গে আশ্রয়ে যান।",
      "আশ্রয় না পেলে নিচু হয়ে বসুন, পা একসঙ্গে রাখুন এবং মাটিতে শুয়ে পড়বেন না।",
      "ধাতব জিনিস ও ছাতা হাতে নেবেন না। বজ্রের সময় চার্জে লাগানো ইলেকট্রনিক যন্ত্র ব্যবহার করবেন না।",
      "বজ্রের শেষ শব্দের পর অন্তত ৩০ মিনিট ভেতরে থাকুন।",
      "বজ্রাহত ব্যক্তিকে স্পর্শ করা নিরাপদ। দ্রুত হাসপাতালে নিন, শ্বাস না থাকলে সিপিআর দিন।",
    ],
    tips_heat: [
      "সকাল ১১টা থেকে বিকেল ৩টা পর্যন্ত বাইরের কাজ এড়িয়ে চলুন।",
      "তৃষ্ণা না পেলেও ঘনঘন পানি, খাবার স্যালাইন বা লেবুর শরবত পান করুন।",
      "হালকা, ঢিলেঢালা সুতির পোশাক পরুন এবং ছাতা বা টুপি ব্যবহার করুন।",
      "শিশু, বয়স্ক ও গর্ভবতী নারীর দিকে বিশেষ নজর রাখুন। বন্ধ গাড়িতে কাউকে রেখে যাবেন না।",
      "মাথা ঘোরা, বমি বা খিঁচুনি হলে ছায়ায় নিয়ে শরীর ঠান্ডা করুন এবং দ্রুত চিকিৎসকের কাছে যান।",
    ],
    tips_quake: [
      "কম্পন শুরু হলে নিচু হোন, মাথা ঢাকুন এবং শক্ত টেবিল বা আসবাব ধরে থাকুন।",
      "জানালা, কাচ, ভারী আসবাব ও ঝুলন্ত জিনিস থেকে দূরে থাকুন। লিফট ব্যবহার করবেন না।",
      "কম্পন থামলে সিঁড়ি দিয়ে খোলা জায়গায় যান। ফাটল ধরা ভবনে ফিরবেন না।",
      "গ্যাসের গন্ধ পেলে চুলা বা বিদ্যুতের সুইচ চালাবেন না, লাইন বন্ধ করুন।",
      "পরবর্তী কম্পনের (আফটারশক) জন্য প্রস্তুত থাকুন।",
      "আগে থেকে জরুরি ব্যাগ গুছিয়ে রাখুন এবং পরিবারের সবাই কোথায় জড়ো হবেন ঠিক করুন।",
    ],

    footer_data:
      "তথ্যের উৎস: USGS (ভূমিকম্প), GDACS (জাতিসংঘ ও EU), Copernicus GloFAS (নদী), এবং ECMWF, NOAA GFS ও DWD ICON আবহাওয়া মডেল (Open-Meteo-র মাধ্যমে)। বাংলাদেশ আবহাওয়া অধিদপ্তর বা কোনো সরকারি সংস্থার সঙ্গে এই প্রকল্পের সম্পর্ক নেই।",
    footer_open: "EarthPulse একটি ওপেন সোর্স প্রকল্প (MIT লাইসেন্স)।",
    footer_code: "কোড দেখুন ও অবদান রাখুন",
  },

  en: {
    page_title: "EarthPulse Bangladesh — Hazard Watch",
    brand_region: "Bangladesh",
    nav_map: "Map",
    nav_outlook: "Outlook",
    nav_forecast: "Forecast",
    nav_rivers: "Rivers",
    nav_quakes: "Earthquakes",
    nav_prepare: "Prepare",
    nav_world: "World dashboard",
    lang_toggle: "বাংলা",
    lang_toggle_label: "বাংলায় দেখুন",
    hero_title: "Bangladesh hazard watch",
    hero_sub: "Open data on cyclones, floods, storms, heat and earthquakes in one place.",
    loading: "Loading…",
    updated: "Updated {when}",
    disclaimer_title: "This is not an official warning",
    disclaimer_body:
      "The risk flags here are automatic, indicative estimates from weather-model output. For signals and warnings, follow the Bangladesh Meteorological Department (BMD), the Flood Forecasting and Warning Centre (FFWC) and the Department of Disaster Management.",
    sample_notice:
      "This is sample data. Live information appears after the first automatic update runs.",
    stale_notice: "Some sources could not be reached, so earlier data is shown for: {sections}.",
    old_notice: "This data is a little old. Check that the scheduled update is running in GitHub Actions.",
    load_error: "Could not load the data. Please try again in a moment.",
    sec_rivers: "rivers",
    sec_quakes: "earthquakes",
    sec_forecast: "forecast",
    sec_events: "cyclones and regional events",

    outlook_title: "Next 3 days",
    outlook_sub: "Flagged only when at least 2 of 3 weather models (ECMWF, GFS, ICON) agree",
    agree_label: "{n} of {total} models agree",
    outlook_none: "No notable risk in the next 3 days according to the model.",
    outlook_from: "from {day}",
    risk_rain: "Heavy rain",
    risk_heat: "Heat",
    risk_wind: "Strong wind",
    risk_thunder: "Thunderstorm",
    risk_rain_hint: "44 mm a day or more",
    risk_heat_hint: "daily high of 36°C or more",
    risk_wind_hint: "gusts of 62 km/h or more",
    risk_thunder_hint: "thunderstorm forecast",
    level_1: "Watch",
    level_2: "High risk",
    level_0: "Normal",
    threshold_note:
      "Watch = 44 mm rain, 36°C, 62 km/h gusts or a thunderstorm. High risk = 89 mm, 38°C, 89 km/h or a thunderstorm with hail. Thresholds follow BMD categories, but model output can be wrong.",

    events_title: "Bay of Bengal and nearby",
    events_sub: "From GDACS, the UN and EU global disaster alert system",
    events_none: "No active cyclone, flood or volcano event in this region right now.",
    event_TC: "Cyclone",
    event_FL: "Flood",
    event_VO: "Volcano",
    event_WF: "Wildfire",
    event_DR: "Drought",
    alert_Green: "Green",
    alert_Orange: "Orange",
    alert_Red: "Red",
    alert_label: "Alert: {level}",
    km_to_coast: "about {km} km from the Bangladesh coast",
    affects_bd: "may affect Bangladesh",
    event_report: "GDACS report",
    events_note:
      "Official cyclone signals (1 to 10) come from BMD. This panel is only for situational awareness.",

    map_title: "Map",
    map_sub: "Divisions, earthquakes and regional events",
    map_focus_bd: "Bangladesh",
    map_focus_all: "Include Bay of Bengal",
    legend_division: "Division (colour = risk level)",
    legend_quake: "Earthquake (size = magnitude)",
    legend_event: "Regional event",
    map_aria: "Map of Bangladesh",

    forecast_title: "7-day forecast by division",
    forecast_sub: "Each cell shows rain (mm) and the daily high (°C)",
    forecast_col_division: "Division",
    rain_unit: "mm",
    gust_unit: "km/h",
    forecast_cell_title: "{division}, {day}: rain {rain} mm, high {tmax}°C, gusts {gust} km/h",
    forecast_note: "Figures are the median of the ECMWF, GFS and ICON models (via Open-Meteo). Cox's Bazar is a district, not a division; it is where cyclones most often make landfall.",
    fc_day_today: "Today",

    rivers_title: "River flow outlook",
    rivers_sub: "Past 7 days and next 10 days, Copernicus GloFAS model",
    rivers_range: "likely {low}–{high}",
    rivers_now: "Now",
    rivers_peak: "Peak",
    rivers_peak_on: "{day}",
    trend_rising: "Rising",
    trend_falling: "Falling",
    trend_steady: "Steady",
    rivers_change: "{pct}% higher",
    rivers_note:
      "This is modelled flow (m³/s), not water level or danger level. The shaded band is the middle 50% of the GloFAS ensemble. For danger-level comparisons and official flood bulletins, see FFWC.",
    rivers_chart_aria: "{name}: now {now}, peak {peak} m³/s in the coming days, trend {trend}",
    cumec: "m³/s",

    quakes_title: "Earthquakes near Bangladesh",
    quakes_sub: "Magnitude {mag}+, past {days} days (USGS)",
    quakes_7d: "Past 7 days",
    quakes_30d: "Past {days} days",
    quakes_strongest: "Strongest",
    quakes_none: "No earthquakes recorded in this region in this period.",
    col_mag: "Mag",
    col_place: "Location",
    col_dist: "From Dhaka",
    col_depth: "Depth",
    col_time: "Time",
    km: "km",
    show_more: "Show more",
    show_less: "Show less",
    quakes_note: "Data and place names come from USGS. Small tremors are not always detected.",

    prep_title: "Prepare and respond",
    prep_sub: "Before, during and after",
    tab_cyclone: "Cyclone",
    tab_flood: "Flood",
    tab_lightning: "Lightning",
    tab_heat: "Heat",
    tab_quake: "Earthquake",
    contacts_title: "Emergency contacts",
    contacts_note: "Numbers can change; confirm them on official websites.",
    contact_999: "National emergency service (police, fire, ambulance)",
    contact_16163: "Fire Service and Civil Defence central control room",
    contact_10941: "BMD recorded weather and flood bulletin (from mobile; call charges apply)",
    sources_title: "Official sources",
    src_bmd: "Bangladesh Meteorological Department (BMD)",
    src_ffwc: "Flood Forecasting and Warning Centre (FFWC)",
    src_ddm: "Department of Disaster Management",
    src_cpp: "Cyclone Preparedness Programme (CPP)",

    tips_cyclone: [
      "Follow BMD signals and the instructions of local CPP volunteers.",
      "When told to evacuate, go to the nearest cyclone shelter without delay. Take dry food, safe water, medicine, a torch and a charged phone.",
      "Keep important documents in a waterproof bag.",
      "Stay off rivers, the sea and open boats while signals are raised. Fishers should stay in safe harbour.",
      "If you stay indoors, switch off gas and power and keep away from windows.",
      "If the wind suddenly drops, do not go outside. Once the eye passes, violent wind returns from the opposite direction.",
    ],
    tips_flood: [
      "When rivers are rising, move valuables, documents and medicine to higher ground early.",
      "Do not walk or drive through floodwater. Even shallow, moving water can knock a person down.",
      "Turn off the main electricity switch and stay clear of fallen wires in water.",
      "If tube wells are submerged, boil water or use purification tablets. Keep oral rehydration salts at home.",
      "Move livestock and feed to safe ground.",
      "Go to a shelter when the administration instructs and follow FFWC bulletins.",
    ],
    tips_lightning: [
      "During a thunderstorm, stay inside a building or a solid house.",
      "Keep away from open fields, haors, ponds, rivers and tall trees. If working in a field, take shelter at once.",
      "If there is no shelter, crouch low with your feet together. Do not lie flat on the ground.",
      "Do not hold metal objects or an umbrella. Do not use electronics that are plugged in and charging.",
      "Wait at least 30 minutes after the last thunder before going out.",
      "A person struck by lightning carries no charge and is safe to touch. Get them to hospital, and give CPR if they are not breathing.",
    ],
    tips_heat: [
      "Avoid outdoor work between 11 am and 3 pm.",
      "Drink water, oral rehydration solution or lemon water often, even if you are not thirsty.",
      "Wear light, loose cotton clothing and use an umbrella or hat.",
      "Check on children, older people and pregnant women. Never leave anyone in a parked car.",
      "For dizziness, vomiting or seizures, move the person into shade, cool them down and get medical help quickly.",
    ],
    tips_quake: [
      "When shaking starts, drop down, cover your head and hold on to a sturdy table or furniture.",
      "Stay away from windows, glass, heavy furniture and hanging objects. Do not use lifts.",
      "When it stops, use the stairs to reach open ground. Do not go back into a cracked building.",
      "If you smell gas, do not light a stove or flip a switch. Shut off the supply.",
      "Be ready for aftershocks.",
      "Pack an emergency bag in advance and agree on a family meeting point.",
    ],

    footer_data:
      "Data from USGS (earthquakes), GDACS (UN and EU), Copernicus GloFAS (rivers) and the ECMWF, NOAA GFS and DWD ICON weather models (via Open-Meteo). This project is not affiliated with the Bangladesh Meteorological Department or any government agency.",
    footer_open: "EarthPulse is open source under the MIT License.",
    footer_code: "Read the code or contribute",
  },
};

export function getLang() {
  return lang;
}

export function onLangChange(callback) {
  listeners.push(callback);
}

export function t(key, vars = {}) {
  const value = (STRINGS[lang] && STRINGS[lang][key]) ?? STRINGS.en[key] ?? key;
  if (typeof value !== "string") return value;
  return value.replace(/\{(\w+)\}/g, (_, name) => (vars[name] ?? `{${name}}`));
}

function locale() {
  return lang === "bn" ? "bn-BD" : "en-GB";
}

export function num(value, digits = 0) {
  if (value == null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat(locale(), {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
}

function dhakaNoon(dateStr) {
  return new Date(`${dateStr}T12:00:00+06:00`);
}

export function weekdayShort(dateStr) {
  return new Intl.DateTimeFormat(locale(), { weekday: "short", timeZone: "Asia/Dhaka" }).format(dhakaNoon(dateStr));
}

export function dayMonth(dateStr) {
  return new Intl.DateTimeFormat(locale(), { day: "numeric", month: "short", timeZone: "Asia/Dhaka" }).format(
    dhakaNoon(dateStr)
  );
}

export function weekdayLong(dateStr) {
  return new Intl.DateTimeFormat(locale(), { weekday: "long", day: "numeric", month: "short", timeZone: "Asia/Dhaka" }).format(
    dhakaNoon(dateStr)
  );
}

export function dateTime(iso) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(locale(), {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Dhaka",
  }).format(new Date(iso));
}

export function relativeTime(iso) {
  const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60000);
  const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: "auto" });
  if (Math.abs(minutes) < 60) return rtf.format(minutes, "minute");
  if (Math.abs(minutes) < 60 * 36) return rtf.format(Math.round(minutes / 60), "hour");
  return rtf.format(Math.round(minutes / 1440), "day");
}

function applyStatic() {
  document.documentElement.lang = lang === "bn" ? "bn" : "en";
  document.title = t("page_title");
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-attr]").forEach((el) => {
    el.dataset.i18nAttr.split(";").forEach((pair) => {
      const [attr, key] = pair.split(":");
      el.setAttribute(attr.trim(), t(key.trim()));
    });
  });
}

export function setLang(next, persist = true) {
  lang = next === "en" ? "en" : "bn";
  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch (e) {
      return;
    }
  }
  applyStatic();
  listeners.forEach((cb) => cb(lang));
}

export function initLang() {
  let saved = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch (e) {}
  // The main dashboard shares this setting and has more languages: this page
  // shows English to anyone who chose one it doesn't have.
  setLang(saved && saved !== "bn" ? "en" : "bn", false);
  const button = document.getElementById("lang-toggle");
  if (button) button.addEventListener("click", () => setLang(lang === "bn" ? "en" : "bn"));
}
