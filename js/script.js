console.log("script is running");

let currentSong = new Audio();
let songs = [];
let currentIndex = 0;
let isShuffle = JSON.parse(localStorage.getItem("shuffle")) || false;
let repeatMode = localStorage.getItem("repeat") || "none"; // none, one, all

// === Restore last state ===
let savedIndex = parseInt(localStorage.getItem("lastSongIndex")) || 0;
let savedVolume = parseFloat(localStorage.getItem("volume")) || 0.5;
currentSong.volume = savedVolume;

// Format seconds to mm:ss
function secondsToMinutesSeconds(seconds) {
  if (isNaN(seconds) || seconds < 0) return "00:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

// Fetch song list from a folder
async function getSongs(folder = "songs") {
  try {
    let a = await fetch(`./${folder}/`);
    if (!a.ok) throw new Error("Failed to fetch");
    let response = await a.text();
    let div = document.createElement("div");
    div.innerHTML = response;
    let as = div.getElementsByTagName("a");
    let songList = [];
    for (let index = 0; index < as.length; index++) {
      const element = as[index];
      if (element.href.endsWith(".mp3")) {
        let file = element.href.split(`/${folder}/`)[1];
        let title = decodeURIComponent(file)
          .replace(/\.mp3$/, "")
          .replace(/\(.*?\)|\[.*?\]/g, "")
          .replace(/_/g, " ")
          .replace(/[^\x00-\x7F]/g, "")
          .replace(/\s+/g, " ")
          .trim();
        let cover = `./${folder}/${file.replace(/\.mp3$/, ".jpg")}`;
        songList.push({ title, file, cover, folder });
      }
    }
    return songList;
  } catch (err) {
    console.warn("Error fetching songs:", err);
    return [];
  }
}

// === Fade transition for smoother playback ===
async function fadeOut(audio, duration = 500) {
  return new Promise((resolve) => {
    let step = audio.volume / (duration / 50);
    let fade = setInterval(() => {
      if (audio.volume - step > 0) {
        audio.volume -= step;
      } else {
        audio.volume = 0;
        clearInterval(fade);
        resolve();
      }
    }, 50);
  });
}

async function fadeIn(audio, targetVolume = savedVolume, duration = 500) {
  return new Promise((resolve) => {
    audio.volume = 0;
    let step = targetVolume / (duration / 50);
    let fade = setInterval(() => {
      if (audio.volume + step < targetVolume) {
        audio.volume += step;
      } else {
        audio.volume = targetVolume;
        clearInterval(fade);
        resolve();
      }
    }, 50);
  });
}

// Load and optionally autoplay music
async function playMusic(index, pause = false) {
  const song = songs[index];
  if (!song) return;

  // Fade out current song if playing
  if (!currentSong.paused) await fadeOut(currentSong, 400);

  currentSong.src = `./${song.folder}/${song.file}`;
  document.getElementById("songTitle").textContent = song.title;

  // Try loading custom cover, fallback to default
  const albumArt = document.getElementById("albumArt");
  albumArt.src = song.cover || "./covers/default.jpg";
  albumArt.onerror = () => (albumArt.src = "./covers/default.jpg");

  document.querySelector(".songtime").innerText = "00:00 / 00:00";
  currentIndex = index;

  document.querySelectorAll(".songList li").forEach((li) =>
    li.classList.remove("playing")
  );
  const activeLi = document.querySelector(
    `.songList li[data-index="${index}"]`
  );
  if (activeLi) {
    activeLi.classList.add("playing");
    activeLi.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  if (!pause) {
    await currentSong.play();
    await fadeIn(currentSong, savedVolume, 400);
    document.getElementById("play").src = "/img/pause.svg";
  }

  // Save current song index
  localStorage.setItem("lastSongIndex", index);
}

// Render playlist
function renderPlaylist() {
  let songUl = document.querySelector(".songList ul");
  songUl.innerHTML = "";
  songs.forEach((song, index) => {
    let li = document.createElement("li");
    li.setAttribute("data-index", index);
    li.innerHTML = `
      <img class="invert" src="/img/music.svg" alt="">
      <div class="info">
        <div>${song.title}</div>
        <div>Unknown Artist</div>
      </div>
      <div class="playnow">
        <span>Play Now</span>
        <img class="invert" src="/img/play.svg" alt="">
      </div>`;
    songUl.appendChild(li);
  });

  document.querySelectorAll(".songList li").forEach((li) => {
    li.addEventListener("click", () => {
      const index = parseInt(li.getAttribute("data-index"));
      playMusic(index);
    });
  });
}

// Handle play/pause
document.getElementById("play").addEventListener("click", () => {
  if (currentSong.paused) {
    currentSong.play();
    document.getElementById("play").src = "/img/pause.svg";
  } else {
    currentSong.pause();
    document.getElementById("play").src = "/img/play.svg";
  }
});

// Next & Previous buttons
document.getElementById("next").addEventListener("click", () => {
  currentIndex = (currentIndex + 1) % songs.length;
  playMusic(currentIndex);
});
document.getElementById("previous").addEventListener("click", () => {
  currentIndex = (currentIndex - 1 + songs.length) % songs.length;
  playMusic(currentIndex);
});

// Update UI on time change
currentSong.addEventListener("timeupdate", () => {
  const current = secondsToMinutesSeconds(currentSong.currentTime);
  const total = secondsToMinutesSeconds(currentSong.duration || 0);
  document.querySelector(".songtime").innerText = `${current} / ${total}`;
  const percent = (currentSong.currentTime / currentSong.duration) * 100;
  document.querySelector(".circle").style.left = `${percent}%`;
});

// Set total duration when metadata loads
currentSong.addEventListener("loadedmetadata", () => {
  const total = secondsToMinutesSeconds(currentSong.duration);
  document.querySelector(".songtime").innerText = `00:00 / ${total}`;
});

// Auto-play next song when current ends
currentSong.addEventListener("ended", () => {
  if (repeatMode === "one") {
    playMusic(currentIndex);
  } else if (isShuffle) {
    let randomIndex;
    do {
      randomIndex = Math.floor(Math.random() * songs.length);
    } while (randomIndex === currentIndex);
    playMusic(randomIndex);
  } else {
    currentIndex = (currentIndex + 1) % songs.length;
    playMusic(currentIndex);
  }
});

// Seekbar click
document.querySelector(".seekbar").addEventListener("click", (e) => {
  const seekbar = e.currentTarget;
  const percent = e.offsetX / seekbar.clientWidth;
  currentSong.currentTime = percent * currentSong.duration;
});

// Add an event listener for hamburger
document.querySelector(".hamburger").addEventListener("click", () => {
  document.querySelector(".left").style.left = "0"
})

// Add an event listener for close button
document.querySelector(".close").addEventListener("click", () => {
  document.querySelector(".left").style.left = "-120%"
})
// Keyboard controls
document.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    document.getElementById("play").click();
  } else if (e.code === "ArrowRight") {
    document.getElementById("next").click();
  } else if (e.code === "ArrowLeft") {
    document.getElementById("previous").click();
  }
});

// Volume control
document.querySelector(".range input").addEventListener("input", (e) => {
  currentSong.volume = e.target.value / 100;
  savedVolume = currentSong.volume;
  localStorage.setItem("volume", savedVolume);
});

// MAIN FUNCTION
async function main() {
  // Auto-load last playlist or default
  const defaultFolder = "songs/hiphop";
  songs = await getSongs(defaultFolder);
  renderPlaylist();
  playMusic(savedIndex, true);

  // Load playlist when album card clicked
  Array.from(document.getElementsByClassName("card")).forEach((card) => {
    card.addEventListener("click", async (item) => {
      const folder = item.currentTarget.dataset.folder;
      songs = await getSongs(`songs/${folder}`);
      renderPlaylist();
      playMusic(0, true);
    });
  });


}

main();

