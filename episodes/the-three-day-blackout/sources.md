# The three-day blackout — Roblox outage, 28–31 October 2021

Research date checked: 13 December 2026. The animation compresses about 73 hours into about 50 seconds. Scenes are schematic and original. No Roblox logos, names on screen, or game assets are shown. The glowing arch is a stand-in for "the game entrance", not a real Roblox screen.

## Sources

- A. Roblox, "Roblox Return to Service" (20 Jan 2022, by Daniel Sturman with Scott Delap, Max Ross and others, with HashiCorp). https://about.roblox.com/newsroom/2022/01/roblox-return-to-service-10-28-10-31-2021 — 73-hour outage 28–31 Oct; about 50 million daily players; hundreds of internal services; **no user data loss and no unauthorized access**; root causes in Consul (new streaming feature under high read/write load + BoltDB freelist problem); single Consul cluster as single point of failure; monitoring depended on the failing system, which slowed diagnosis; attempts to fix took until 30 Oct afternoon (streaming disabled, writes back to ~300 ms); caches rebuilt overnight; players let back in **in roughly 10% increments** on 31 Oct, 100% at 16:45, 73 hours after the start. Engineers worked around the clock as one team.
- B. Roblox CEO David Baszucki, "An Update on Our Outage" (1 Nov 2021). https://about.roblox.com/newsroom/2021/11/update-recent-service-outage — problems began Thursday afternoon 28 Oct; teams worked around the clock; a core system was overwhelmed by a subtle bug in backend service communications under heavy load; **not due to any peak in external traffic or any particular experience**; caused by growth in the number of servers; most services could not communicate or deploy; recovery via performance tuning, re-configuration and scaling back load.
- C. BBC News, "Roblox CEO apology after three-day blackout" (1 Nov 2021). https://www.bbc.com/news/technology-59120085 — three-day blackout from Thursday; millions unable to get online; "subtle bug" under heavy load; Chipotle speculation was wrong per Roblox.
- D. BBC Newsround, "Roblox: Why did the game go down this weekend?" (2 Nov 2021). https://www.bbc.co.uk/newsround/59118054 — millions unable to log on 28–31 Oct; updates through the weekend; back online late Sunday.
- E. The Verge (30–31 Oct 2021). https://www.theverge.com/2021/10/30/22754107/roblox-down-outage-chipotle-server-issues-status and https://www.theverge.com/2021/10/31/22756186/roblox-back-online-outage-weekend-chipotle — first issues about 7 p.m. ET on 28 Oct; Roblox said the outage was **not related to any specific experiences or partnerships**; regions brought back incrementally on Sunday.
- F. CNBC (1 Nov 2021). https://www.cnbc.com/2021/11/01/gaming-platform-roblox-comes-back-online-after-three-day-outage.html — began about 7 p.m. ET on Thursday 28 Oct; Chipotle speculation denied by Roblox.
- G. TechCrunch / Sensor Tower (2 Nov 2021). https://techcrunch.com/2021/11/02/roblox-outage-helped-boost-games-like-among-us-and-minecraft-report-finds — average time in the Roblox app down 93% week over week during the outage; usage rose in Minecraft and Among Us. (Context only; not used as a spoken claim.)

| Shots | Claim in the video | Evidence |
| --- | --- | --- |
| 1–3 | Roblox went dark over Halloween weekend; millions could not join; the outage lasted three days (73 hours) | A, C, D, E, F |
| 4–6 | Rumors blamed a food promotion; Roblox said the rumor was false and no partnership caused it | B, C, E, F |
| 7 | No crowd/traffic surge caused it ("no peak in external traffic") | B, C, E |
| 8–10 | A core internal system slowed under load; services could not find or talk to each other, so games could not start | A, B |
| 11–12 | Engineering teams worked around the clock / through the night; a small hidden bug under load was a key cause | A, B |
| 13 | Early restart attempts failed and recovery took longer than expected | A, B |
| 14 | By Saturday (30 Oct) the streaming cause was found and disabled; writers returned to normal speed | A |
| 15 | The team restarted carefully instead of rushing | A ("thoughtful and careful" return; gradual ramp) |
| 16–17 | On Sunday players were let back in small increments (about 10% at a time), with checks between waves | A, E |
| 18 | Then Roblox was fully back everywhere (100% access, 31 Oct) | A, D, E, F |
| 19 | 73 hours had passed | A |
| 20–21 | No player account/data loss; no unauthorized access ("no outsider broke in") | A |
| 22–23 | The world returned and players celebrated (schematic ending, not a literal event claim) | Ending image only |

Limits: spoken lines simplify the Consul/BoltDB/streaming technical chain into "core system slowed" and "tiny bug under load" — the full two-cause detail is in source A above. "Food promotion" refers to the Chipotle Halloween promotion rumor (C, E, F); the brand is not named on screen. Times are compressed: the "Saturday" line covers the 30 Oct breakthrough (A). The server room, portal arch, queue, and blocky players are original schematic art, not screenshots of Roblox.
