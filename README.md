# Islamic TV App — Daily Hadith & Azan for Google TV

A full-screen mosque display for **Google TV** and any big-screen browser: **Automatic Azan & Prayer Times** synchronized with **[Awqat.com.au](https://www.awqat.com.au/)** and mosques' own timetables, the **Iqamah countdown**, **Quran recitation**, and a **Daily Hadith from every collection on [sunnah.com](https://sunnah.com/)** (50,884 Hadiths).

The app is built from `index.html` → `src/tv/`, with the prayer-time & Azan engine, components and data in `src/shared/`. It was split out of the [Daily Hadith & Azan](https://github.com/IsamicApps/Azan) project, which is now the phone app only. The old TV address, isamicapps.github.io/Azan/tv/, redirects here. The first time a TV is redirected, its settings come with it in the link (`#import=…`, read by `src/tv/importSettings.ts`): the mosque, Azan voices, theme, Quran position and so on.

---

## 🌟 Features

### 📺 On the TV
- **Remote-control (D-pad) navigation**: arrows move focus, OK selects, Back closes dialogs; Channel +/− browses Hadiths.
- **"Press OK to Start" screen** — the one remote press lets the TV play the Azan automatically afterwards.
- **Mosque picker**, full-screen landscape layout, live next-prayer countdown and Iqamah times.
- **Iqamah countdown and "prayer in progress"**: between the Adhan and the Iqamah a full-screen countdown is shown, then the screen dims while the prayer is on.
- **The sun at the Azan and the prayer**: the Azan popup, the Iqamah countdown and the prayer screen show the 3D sun path as it is at that moment, with the prayer being called marked in gold and, on the TV, what the sun does at that time (`src/shared/components/tv/PrayerSunPath.tsx`). During the prayer it is dim and doesn't move. Only one sun path is drawn at a time: the countdown behind the Azan popup waits until the popup closes.
- **Hadith slide speed**: each Hadith stays 10 sec, 15 sec, 25 sec (default), 45 sec, 1 min, 2 min or 5 min, or the slides can be paused (under **More**, or **S** key).
- **Iqamah**: when the Iqamah countdown ends, the TV plays the Iqamah of Masjid al-Haram, Makkah (`public/audio/iqamah_makkah.mp3`, from [this recording](https://www.youtube.com/shorts/WyK1Rf0AiZQ)). Once per prayer, only at the moment itself, and silent with Auto-Azan muted. In the Azan voices dialog it can be turned off for all prayers or one by one ("Iqamah on/off" on each prayer), or listened to.
- **Du'a after the Azan**: when the Azan finishes, the popup turns to the Du'a and plays it as recited at Masjid al-Haram, Makkah (`public/audio/dua_makkah.mp3`, from [this recording](https://www.youtube.com/watch?v=4VQ8TKhopEU), without its opening "Allahu Akbar"). When it ends, the popup closes and the Iqamah countdown shows; after the prayer the screen and the Quran carry on from where they were. In the Azan voices dialog it can be turned off (the popup then closes when the Azan ends), and the recitation changed or listened to: Masjid al-Haram (default), Masjid an-Nabawi (muezzin Mahdi Barri, [recording](https://www.youtube.com/watch?v=ZtoiaPFsH_o)), Mishary Rashid Alafasy ([recording](https://www.youtube.com/watch?v=-N33WY2514o)) or Saad Al-Qureshi ([recording](https://www.youtube.com/watch?v=v_PcHtpYDUs)), each cut to the Du'a alone (`public/audio/dua_*.mp3`).
- **Bottom bar**: language, Quran, Adhkar, mosque and Azan on/off, then **More** (`src/shared/components/tv/MoreMenu.tsx`) for the sun path, Azan voices, theme, slide speed, brightness, wall-clock mode, full screen and the list of shortcuts. A setting there changes with each press and the menu stays open. Every shortcut key works without opening it.
- **Screen brightness**: dim the whole screen to 85%, 70%, 55%, 40% or 25% (under **More**, or **B** key).
- **Quran recitation** (Quran button or **Q** key): any of the 114 surahs from 13 reciters (pick one from the scrolling reciter row) through the [Quran Foundation](https://api-docs.quran.foundation) Quran.com API, plus Muhammad al-Faqih streamed from [Quran Central](https://qurancentral.com/audio/muhammad-al-faqih) and Islam Sobhi from [mp3quran.net](https://www.mp3quran.net/eng/islam) (109 surahs there, without 37, 39, 40, 45 and 65: those are greyed out in the surah list, and the next/previous surah and "Continue to the next surah" skip them). At the end of the row are **English translations**, from the Islamic Network's CDN (the audio listed by [alquran.cloud](https://alquran.cloud/api)): Ibrahim Walk reading Saheeh International in English only, one file per verse played in turn (so the verse and its translation show, whatever the Hadith language), and Alafasy, Muhammad Ayyub, and Sudais & Shuraym recited in Arabic with an English translation after each verse (Saheeh International, Muhsin Khan, Pickthall; one file per surah, so like al-Faqih they show the surah's name). Last in the row is **Quran Tafsir Afaan Oromoo By Sheekh Muhammad Rashaad Abdullee**, the Quran explained in Oromo (it reads each passage with a long explanation, not verse by verse), streamed surah by surah from the [Internet Archive](https://archive.org/details/Translation_of_the_Noble_Quran_in_the_Oromo_Language-HQ-Audio-MP3) (the files' names follow no one pattern, so they are listed in `src/shared/data/oromoQuran.json`); also shown by the surah's name, without verse timings. After it, the **Somali translation** by Abdullah Hasan Yaqoub, from [QuranEnc](https://quranenc.com/en/browse/somali_yacob/), one file per verse played in turn (`d.quranenc.com/data/audio/somali_yacob/SSSVVV.mp3`), so the verse is shown as it is read. A second choice, **Al-Hudhaify + Somali Translation**, recites each verse in Arabic first (Ali al-Hudhaify's verse files on [everyayah.com](https://everyayah.com/), the recitation QuranEnc pairs with this translation), then its Somali; the Somali, about 5 LU louder, is turned down to match. With an Arabic reciter from Quran.com, **English translation after each verse** (button in the Quran dialog, off by default) reads each verse's Saheeh International translation (Ibrahim Walk) when its Arabic ends, using the verse timings, then carries on with the Arabic. The last verse's English waits for the end of the audio. Not offered for Maher al-Mu'aiqly, whose Quran.com timings belong to another recording (so his verse isn't shown either), or Yasser ad-Dussary, whose timings are up to a second off. Each verse's English is loaded while its Arabic is recited, so it starts as soon as the verse ends; reciters louder than the English (Sudais, Abdul Basit, al-Husary, al-Minshawi) are turned down to its level while it is on. The button is always shown, greyed out with the reason for a reciter it can't follow. The verse being recited is shown in Uthmani script, with the Saheeh International translation when the Hadith language is English (Quran Central has no verse timings, so for al-Faqih the screen shows the surah's name and the progress bar instead). Quran Central refuses audio requests that name another site as the referrer, so `index.html` sets `<meta name="referrer" content="no-referrer">`. Plays on to the next surah (optional), pauses by itself for the Adhan, the Iqamah and the prayer, and carries on by itself from the same place once the prayer is over (on Friday it stays paused after the Dhuhr Azan for Jumu'ah, until Play is pressed). Always carries on from where it stopped: after a pause, the prayer, the TV hiding the app, or a dropped connection; after the app is closed, the Quran dialog offers "Continue … from verse N". Remote: Play/Pause, Channel +/− for the next/previous surah, Back to stop.
- **Screen and Hadith languages separately** (language button or **L** key): English or العربية for the screen (menus, prayer times, dates, right-to-left layout) and for the Hadith text independently. Strings live in `src/shared/i18n.ar.ts`, keyed by their English text.
- **Sun path in 3D** (under **More** in the footer, or **P** key): a mosque facing the Qibla under its own sky, with the sun's real path for the day and the mosque's prayer times marked on it. The sun, the shadows and the colour of the sky follow the time; "Play the day" runs through 24 hours, and choosing a prayer moves the sun there and says what it does at that moment. The Asr explanation follows the shadow at the mosque's own Asr time (once the height of the object, or twice for mosques that publish the Hanafi Asr). It closes by itself for the Azan and the Iqamah countdown. After every fifth Hadith slide it also takes the Hadith's place for 15 seconds, with the sun where it is at that moment ("Show between Hadiths" in its menu turns that off). The sun's position is worked out in `src/shared/utils/sunPath.ts`. The picture is drawn with WebGL 2 (`src/shared/components/tv/sunPathGl.ts`): real sunlight and shadows, clouds, stars and the mosque's lights after sunset, over a mosque built from triangles in `sunPathModel.ts`, with no 3D library or download. On a TV that can't keep up it is drawn smaller, and then, or without WebGL 2, as the plainer picture in `sunPathScene.ts`.
- **Wake Lock & OLED micro-drift** so the screen stays on without burn-in.
- **On a phone** (a touch screen under 500 px on its shorter side) the app switches to a phone layout instead of the shrunk TV screen: the mosque and clock, the next prayer, the day's times, then the Hadith or the Quran in one scrolling column, with Quran, Mosque, Azan voices, language, theme and Azan on/off in a bar at the bottom (`src/tv/phone.ts`, `renderPhone` in `SmartTvDisplayView.tsx`). The menus and overlays keep their TV design, laid out 720 px wide and zoomed to the phone (`.phone-overlays` in `src/tv/tv.css`). The Hadith doesn't change by itself on a phone. Never used on a TV, a tablet or in the Android app.

### 🎨 Themes (under **More**, or **T** key)
Defined in `src/shared/theme.ts`. In every theme gold (`accent`) marks only the next prayer, the chosen item and the main button, green only the Iqamah and what is on now, and the remote's position has its own light outline (`src/tv/tv.css`); the menus share these through `src/shared/components/tv/menuStyles.ts` and `MenuHeader.tsx`:
- **Time of day**: the background follows the selected mosque's prayer times: dawn blues from Fajr, teal by day, gold from Asr, plum from Maghrib and night after Isha, fading between them. Suits a screen left on all day.
- **Day & night**: light Parchment from sunrise until Maghrib, Obsidian at night.
- **Obsidian, Emerald, Sapphire, Royal gold** (dark) and **Parchment** (light).
- **Ramadan**: a crescent and lantern appear in the header during Ramadan, and the time-based themes use a deeper indigo at night.

### 🕌 Azan & prayer times
- **Same times as Awqat**: for the mosques on [awqat.com.au](https://www.awqat.com.au/), Adhan times, Iqamah, Jumu'ah and the Hijri date follow each mosque's Awqat page. Daylight saving is applied automatically. Mosques not on Awqat use the built-in calculation.
- **Mosques' own timetables**: Preston Mosque (Islamic Society of Victoria, [isv.org.au](https://isv.org.au/)) uses the yearly Adhan and Iqamah timetable it publishes on its website (The Masjid App widget); add another Masjid App mosque in `scripts/sync-mosque-timetables.mjs`.
- **Daily sync**: `.github/workflows/sync-prayer-times.yml` re-downloads both every day (`npm run awqat:data`, `npm run mosques:data`), checks that the new times are plausible (`npm run test:data`: in order, sunrise and midday where the sun puts them, no mosque lost), and when anything changed commits, builds and deploys to the `gh-pages` branch. It never expects exact times, as mosques change theirs. When it fails it opens a GitHub issue, closed by the next good sync.
- **Old times are shown as old**: each good sync writes its date to `sync.json` on the site. When the last one is more than three days old the screen says "Times last updated …" under the date, and a browser left open since before newer times came out asks for a reload.
- **Azan recordings**: Makkah, Madinah, Mishary Rashid Alafasy, Masjid Al-Aqsa, Sheikh Abdul Basit, and a gentle chime (`public/audio/`).

### 📖 Daily Hadith
- **All 17 sunnah.com collections**, in a shuffled order of the whole library so every Hadith appears once before any repeats.
- **Grades** (Sahih, Hasan…) from [hadith-api](https://github.com/fawazahmed0/hadith-api); only Sahih, Hasan and ungraded Hadiths are shown.
- **Data**: built by `npm run hadith:data` from [hadith-json](https://github.com/AhmedBaset/hadith-json) into `public/hadith/v3/` — an index plus 100-Hadith chunks. The bundled Bukhari pool is the offline fallback.

---

## 📺 Android TV app

`android/` is a small Android app that shows the TV page full screen. Compared with opening the page in a browser:
- **Opens when the TV turns on**, and goes straight to the prayer times (no "Press OK to Start"), so the Azan plays on time after a power cut.
- **Sound plays without a key press**, the screen stays on, and the page keeps running when another app is in front.
- **Appears in the TV's app list** with its own banner. Back on the remote closes the Azan popup, the Iqamah countdown, dialogs and the Quran. On the prayer times the first Back shows "Press Back again to leave" and a second one within 3 seconds goes to the home screen (the app keeps running, as after Home), so a stray press can't take the prayer times off the screen.
- If the internet isn't up yet, it shows "Waiting for the internet…" and tries again every 30 seconds.
- **Open for the Azan** (Azan menu, off unless turned on; TVs only): at each Azan time the app comes to the front over whatever is on, or wakes the TV from standby, plays the Azan, the Iqamah countdown and the Iqamah, and when the prayer is over goes back to what was on (after waking the TV, the screen may sleep again on the TV's own timer). Each prayer can be left out. Pressing a button on the remote keeps the app on screen. The page sends the next week of Azan times to the app (`android/…/AzanBridge.java`, `src/shared/utils/azanWake.ts`), which keeps an alarm for the next one and opens 45 seconds early. It needs **Display over other apps**, and **Alarms & reminders** to open on the minute (without it, up to 10 minutes early); the menu shows an **Allow** button for whichever is missing. A TV switched off at the wall, or in a deep "eco" standby, can't be woken.

It shows the live site, so changes to the web app reach every TV without a new APK: each build writes `version.json`, and a TV running the app checks it every 15 minutes and reloads itself at a quiet moment (no Azan, Iqamah, prayer, Quran or open menu). `.github/workflows/android.yml` builds a new APK only when `android/` changes, signs it with the release key (repo secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`), and publishes it as the latest release.

**Install on Google TV / Android TV**
1. On the TV, install **Downloader** (by AFTVnews) from the Play Store.
2. Settings → System → About → press **Android TV OS build** 7 times to turn on developer options. Then Settings → Apps → Security & restrictions → **Unknown sources** → allow **Downloader**.
3. In Downloader, open `https://github.com/IslamicApplications/IslamicTvApps/releases/latest/download/DailyHadithAzan-TV.apk` and install.
4. To open it automatically when the TV turns on: Settings → Apps → Special app access → **Display over other apps** → allow **Daily Hadith & Azan** (Android 10 and later need this to open an app at start-up).

The menu names differ a little between TV makes.

**Google Play**: `play-store/README.md` has the step-by-step guide, the store listing text (English and Arabic), the answers for the Play Console forms, the graphics and screenshots. The privacy policy is at https://islamicapplications.github.io/IslamicTvApps/privacy.html.

## 🚀 Getting Started

```bash
git clone https://github.com/IslamicApplications/IslamicTvApps.git
cd IslamicTvApps
npm install

# Development server: http://localhost:5180/
npm run dev

# Build for production (into dist/)
npm run build
```

**Dev site**: pushing to the `dev` branch publishes it to https://islamicapplications.github.io/IslamicTvApps/dev/ (`.github/workflows/deploy-dev.yml`), to try changes on a TV before they reach `main`. Only `dev/` on `gh-pages` changes, so the live site and the TVs running it are left alone. The dev site shares the live site's address, so a browser that opens both shares its settings between them.

## Tests

The tests run on a frozen copy of the prayer data (`tests/fixtures/`), so a mosque changing its times can't fail them; only `tests/syncedData.test.ts` reads the real files. `npm test` checks prayer times for every mosque over a year, the match with Awqat, daylight saving, the Hijri calendar, the Arabic interface and the daily Hadith order. It also checks the TV's own features (`tests/tvFeatures.test.ts`): the Iqamah countdown and prayer screen, when the Iqamah sound plays (live only, once, muted or off), carrying the Quran on from where it stopped, and the settings import. `.github/workflows/test.yml` runs them on every push.

## 🛠️ Tech Stack
- **React 19** + **TypeScript** + **Vite**
- **Tailwind CSS v4**
- **Lucide Icons**

## 📜 License
MIT License. Content sourced from authentic public Islamic datasets.
