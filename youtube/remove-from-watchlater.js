(async () => {
    const DELAY = 300;
    const LIMIT = Infinity; // Change to 10 for a test run

    const sleep = ms => new Promise(r => setTimeout(r, ms));

    const isWatchLater = () =>
        location.hostname === "www.youtube.com" &&
        location.pathname === "/playlist" &&
        new URLSearchParams(location.search).get("list") === "WL";

    if (!isWatchLater()) {
        console.error("Open your Watch Later playlist first.");
        return;
    }

    if (window.watchLaterRunning) {
        console.warn("Script is already running.");
        return;
    }

    window.watchLaterRunning = true;
    window.stopWatchLater = false;

    const processed = new Set();
    const start = Date.now();
    let removed = 0;

    const visible = el => el.getClientRects().length > 0 &&
        getComputedStyle(el).visibility === "visible";

    const getVideos = () => [...document.querySelectorAll(
        "ytd-playlist-video-renderer, #primary yt-lockup-view-model"
    )].filter(el => el.querySelector('a[href*="/watch?v="]'));

    const getId = el => new URL(
        el.querySelector('a[href*="/watch?v="]').href
    ).searchParams.get("v");

    const findRemoveButton = () => [...document.querySelectorAll(
        "ytd-menu-service-item-renderer, yt-list-item-view-model"
    )].find(el =>
        visible(el) &&
        el.textContent.trim().toLowerCase() ===
            "remove from watch later"
    );

    const waitFor = async (fn, timeout = 5000) => {
        const deadline = Date.now() + timeout;

        while (Date.now() < deadline && !window.stopWatchLater) {
            const result = fn();
            if (result) return result;
            await sleep(100);
        }

        return null;
    };

    const nextVideo = () => getVideos().find(
        el => !processed.has(getId(el))
    );

    try {
        while (
            !window.stopWatchLater &&
            isWatchLater() &&
            removed < LIMIT
        ) {
            let video = nextVideo();

            // Attempt to load additional videos.
            if (!video) {
                window.scrollTo(0, document.documentElement.scrollHeight);
                video = await waitFor(nextVideo, 8000);

                if (!video) {
                    console.log("No more videos found.");
                    break;
                }
            }

            const id = getId(video);

            const menu = video.querySelector(
                'button[aria-label="Action menu"], ' +
                'button[aria-label="More actions"], ' +
                'ytd-menu-renderer yt-icon-button button, ' +
                '#menu button, [class*="MenuButton"] button'
            );

            if (!menu) {
                console.warn("Could not find video menu. Stopping.");
                break;
            }

            video.scrollIntoView({ block: "center" });
            menu.click();

            const removeButton = await waitFor(findRemoveButton);

            if (!removeButton) {
                console.warn("Could not find remove button. Stopping.");
                break;
            }

            if (window.stopWatchLater || !isWatchLater()) break;

            removeButton.click();
            processed.add(id);
            removed++;

            const elapsed = ((Date.now() - start) / 60000).toFixed(2);

            console.log(
                `[Watch Later] Removal clicks: ${removed} | ${elapsed} min`
            );

            await sleep(DELAY);

            // Ensure the previous menu has closed.
            if (!await waitFor(() => !findRemoveButton())) {
                console.warn("Menu did not close. Stopping.");
                break;
            }
        }
    } finally {
        window.watchLaterRunning = false;

        console.log(
            `Finished. Issued ${removed} removal clicks. ` +
            `Refresh the page to verify.`
        );
    }
})();
