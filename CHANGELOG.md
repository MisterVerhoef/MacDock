# MacDock Changelog

## v0.4.0
- **In-app Auto-Updater (C# & Rust)**: Controleert automatisch bij het opstarten (en handmatig via Instellingen, Top Bar of Spotlight) op nieuwe GitHub Releases.
- **Tahoe Liquid Glass Update-melding & Release Info**: Toont een glazen updatemelding en een overzichtelijk release-notes venster met wat er nieuw is, plus een subtiele `Update`-badge in de bovenbalk.
- **Veilige 1-klik update met SHA-256 verificatie**: Downloadt direct `MacDock.exe` of `MacDock-Rust.exe` via HTTPS vanaf GitHub, verifieert de SHA-256 hash tegen `SHA256SUMS.txt`, vervangt het bestand atomisch zonder taakbalkverlies en herstart automatisch.
- **Nieuw Updates-tabblad in Instellingen**: Bekijk je huidige versie, schakel automatische updatecontrole aan/uit, lees release-informatie en start direct een update.

## v0.3.0
- **MacDock Spotlight (`Alt+Space`)**: Zwevende Tahoe Liquid Glass snelstarter voor open vensters op titel, geïnstalleerde/vastgezette apps, inline rekenmachine (`Enter` kopieert resultaat) en snelle systeemacties (`Sluimerstand`, `Slaapstand`, `Vergrendelen`, `Instellingen`).
- **Tahoe Liquid Glass Contextmenu & Boven-positie**: Volledig gestileerd glazen rechtermuisklikmenu met inline Dock-positie switcher (`Links`, `Onder`, `Boven`, `Rechts`).
- **Single-instance beveiliging**: Gedeelde mutex voorkomt dubbele exemplaren tussen C# en Rust en opent netjes het bestaande venster zonder de taakbalk te verstoren.
