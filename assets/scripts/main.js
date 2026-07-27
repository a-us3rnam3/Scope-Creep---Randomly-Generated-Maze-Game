/**
 * Author: Marcus Rotaru
 * Date Created: March 9, 2026
 * Description:
 * This file implements a maze speedrunning game using HTML5 canvas.
 * The player navigates through procedurally generated rooms to reach
 * the exit as quickly as possible. The game includes map generation,
 * player movement, rendering, scoring, and a countdown timer.
 */

const DIR_OFFSETS = {
    "n": [0, -1],
    "e": [1, 0],
    "s": [0, 1],
    "w": [-1, 0],
}

const OPPOSITE = {
    n: "s",
    s: "n",
    e: "w",
    w: "e"
};

/**
 * Represents a single room in the maze.
 * Stores its position, type, and available exits.
 */
class Room {
    /**
    * Creates a new Room object.
    * @param {number} x - X-coordinate of the room
    * @param {number} y - Y-coordinate of the room
    * @param {number} exits - Number of exits (connections) to generate
    * @param {string} type - Type of room (e.g., 'h' for hallway, 'e' for exit)
    */
    constructor(x, y, exits, type) {
        this.x = x;
        this.y = y;
        this.type = type;
        this.exits = new Set();
        for (let i = 0; i < exits; i++) {
            const dirs = ['n', 'e', 's', 'w'];
            let dir;
            do {
                dir = dirs[Math.floor(Math.random() * 4)];
            } while (this.exits.has(dir));
            this.exits.add(dir);
        }
    }

    /**
    * Calculates the coordinates of neighboring rooms based on exits.
    * @returns {Object} Mapping of direction -> {x, y} coordinates
    */
    get neighbors() {
        const result = {};
        for (let dir of this.exits) {
            const [dx, dy] = DIR_OFFSETS[dir];
            result[dir] = { x: this.x + dx, y: this.y + dy };
        }
        return result;
    }

    /**
     * Determines which directions are walls (i.e., no exits).
     * @returns {Array} Array where index 0 is room position, remaining values are wall directions
     */
    get walls() {
        const startList = ['n', 'e', 's', 'w'];
        let wallList = [{ x: this.x, y: this.y },];
        for (let dir of startList) {
            if (!this.exits.has(dir)) {
                wallList.push(dir)
            }
        }
        return wallList;
    }
}


window.addEventListener("load", function () {
    let state = "splash";
    const c = document.getElementById("testCanvas");
    const helpBtn = document.getElementById("helpBtn");
    const helpMenu = document.getElementById("helpMenu");
    const UI = document.getElementById("ui");
    const timerDisp = document.getElementById("timer");
    const scoreDisp = document.getElementById("score")

    c.width = window.innerWidth;
    c.height = window.innerHeight;

    var transX = c.width * 0.5,
        transY = c.height * 0.5;
    const ctx = c.getContext("2d");
    ctx.translate(transX, transY);

    let rooms;
    let possibleRooms;
    let wallList;
    let mapSize = 50;

    const SIZE = 40
    let minX = 0;
    let maxX = 0;
    let minY = 0;
    let maxY = 0;
    let furthestRoom;
    let furthRmDist = 0;

    let charLoc = [0, 0];
    const LIGHT = SIZE / 8;
    const dist = SIZE;

    let timeLim = 50;
    let timeLeft = timeLim;
    let score = 0;
    let highScore = Number(localStorage.getItem("mazeHighScore")) || 0;

    timerDisp.innerHTML = `Time: ${timeLeft}`;



    let alpha = 0.1;
    let splashInterval = setInterval(function () {
        if (state !== "splash") {
            clearInterval(splashInterval);
            return;
        }

        drawSplash(alpha);
        alpha += 0.01;
        if (alpha >= 1) alpha = 1;
    }, 16);

    drawSplash(alpha)

    helpBtn.addEventListener("pointerup", (e) => {
        e.stopPropagation();
        helpMenu.classList.add("show");
    });

    helpMenu.addEventListener("touchend", (e) => {
        e.stopPropagation();
        helpMenu.classList.remove("show");
    });

    helpMenu.addEventListener("click", (e) => {
        e.stopPropagation();
        helpMenu.classList.remove("show");
    });

    let startX = 0, startY = 0;
    document.addEventListener('touchstart', (e) => {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
    });

    document.addEventListener('touchend', (e) => {

        if (helpMenu.classList.contains("show")) return;

        if (state === "splash" || state === "end") {
            if (tryStartGame()) return;
        }

        if (state !== "playing") return;

        const endX = e.changedTouches[0].clientX;
        const endY = e.changedTouches[0].clientY;
        const diffX = startX - endX;
        const diffY = startY - endY;

        if (Math.abs(diffX) > Math.abs(diffY)) {
            if (diffX > 50) inputEvents("left");
            else if (diffX < -50) inputEvents("right");
        } else {
            if (diffY > 50) inputEvents("up");
            else if (diffY < -50) inputEvents("down");
        }
    });

    window.addEventListener("keydown", (e) => {
        if (state === "splash" || state === "end") {
            if (tryStartGame()) return;
        }

        if (state !== "playing") return;

        if (e.key === "w") inputEvents("up");
        else if (e.key === "s") inputEvents("down");
        else if (e.key === "a") inputEvents("left");
        else if (e.key === "d") inputEvents("right");
    });


    //->->->->->-FUNCTIONS-<-<-<-<--<-//

    //-------GENERAL-------//

    /**
     * Starts and updates the countdown timer.
     * Ends the game when time reaches zero.
     */
    function timer() {
        timeLeft = timeLim;
        let timerInterval = setInterval(function () {
            timeLeft -= 1;

            if (timeLeft < 0) {
                UI.classList.remove("show");
                state = "ending";
                fadeEnd();
                clearInterval(timerInterval);
                mapSize = 50;
                return;
            }
            timerDisp.innerHTML = `Time: ${timeLeft}`;
        }, 1000);
    }

    //>>>>>>>>GENERAL<<<<<<<//

    //-------INPUT LOGIC-----//

    /**
    * Attempts to start or restart the game.
    * Only works if the game is on the splash or end screen.
    * @returns {boolean} True if the game successfully starts
    */
    function tryStartGame() {
        if (state !== "splash" && state !== "end") {
            return false;
        }

        state = "animating";

        startX = 0;
        startY = 0;
        score = 0;
        scoreDisp.innerHTML = "Score: 0";
        reInitializeForMap(mapSize);

        animateFall(600, () => {
            state = "playing";
            inputEvents("");
            UI.classList.add("show");
            timer();
        });

        return true;
    }

    /**
    * Handles player movement and interaction.
    * Prevents movement through walls and checks for reaching the exit.
    * Also updates rendering and lighting effects.
    * 
    * @param {string} direction - Movement direction ("up", "down", "left", "right")
    */
    function inputEvents(direction) {
        if (state !== "playing") return;
        if (helpMenu.classList.contains("show")) return;

        ctx.clearRect((minX - 2.5) * SIZE, (minY - 2.5) * SIZE, (maxX - minX + 4) * SIZE, (maxY - minY + 4) * SIZE);
        let roomIn;
        for (let room of rooms) {
            if (room.x == charLoc[0] && room.y == charLoc[1]) {
                roomIn = room;
            }
        }
        let charWallList = roomIn.walls;

        if (direction === "up" && !charWallList.includes('n')) {
            charLoc[1] -= 1;
            ctx.translate(0, dist)
        } else if (direction === "down" && !charWallList.includes('s')) {
            charLoc[1] += 1;
            ctx.translate(0, -dist)
        } else if (direction == "left" && !charWallList.includes('w')) {
            charLoc[0] -= 1;
            ctx.translate(dist, 0);
        } else if (direction == "right" && !charWallList.includes('e')) {
            charLoc[0] += 1;
            ctx.translate(-dist, 0)
        }

        for (let room of rooms) {
            if (room.x == charLoc[0] && room.y == charLoc[1]) {
                roomIn = room;
            }
        }
        if (roomIn.type == 'e') {
            mapSize *= 1.2;
            score += 1;
            scoreDisp.innerHTML = `Score: ${score}`
            reInitializeForMap(mapSize);
        }

        drawMap(rooms, possibleRooms, wallList);
        ctx.beginPath();
        ctx.arc(charLoc[0] * SIZE, charLoc[1] * SIZE, SIZE / 4, 0, 2 * Math.PI);
        ctx.fillStyle = "rgba(38, 255, 110, 0.5)";
        ctx.fill();

        // Create radial gradient (center to edge)
        const gradient = ctx.createRadialGradient(
            charLoc[0] * SIZE, charLoc[1] * SIZE, 0, charLoc[0] * SIZE, charLoc[1] * SIZE, SIZE * LIGHT);

        // Add color stops: transparent at center, black at edges
        gradient.addColorStop(0, "rgba(0, 0, 0, 0)");
        gradient.addColorStop(1, "rgba(0, 0, 0, 1)");

        ctx.fillStyle = gradient;
        ctx.fillRect((minX - 2.5) * SIZE, (minY - 2.5) * SIZE, (maxX - minX + 4) * SIZE, (maxY - minY + 4) * SIZE);

    }

    //>>>>>>>>INPUT LOGIC<<<<<<<//

    //--------MAP GENERATION------//

    /**
    * Converts (x, y) coordinates into a unique string key.
    * Used for tracking visited/occupied positions.
    * 
    * @param {number} x - X-coordinate
    * @param {number} y - Y-coordinate
    * @returns {string} Unique coordinate key
    */
    function key(x, y) {
        return `${x},${y}`;
    }

    /**
    * Generates a new maze and resets player state.
    * Also determines the furthest room to assign as the exit.
    * 
    * @param {number} mapSize - Number of rooms to generate
    */
    function reInitializeForMap(mapSize) {

        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.translate(transX, transY);

        [rooms, possibleRooms, wallList] = makeMap(mapSize);
        charLoc = [0, 0];

        minX = 0;
        maxX = 0;
        minY = 0;
        maxY = 0;
        furthestRoom;
        furthRmDist = 0;


        for (let room of rooms) {
            if (room.x > maxX) maxX = room.x;
            if (room.x < minX) minX = room.x;
            if (room.y > maxY) maxY = room.y;
            if (room.y < minY) minY = room.y;

            if ((room.x) ** 2 + (room.y) ** 2 > furthRmDist) {
                furthestRoom = room;
                furthRmDist = (room.x) ** 2 + (room.y) ** 2;
            }
        }

        furthestRoom.type = 'e'

        inputEvents("");
    }

    /**
    * Generates a procedural maze using random expansion.
    * Rooms are added by selecting from possible neighboring positions.
    * 
    * @param {number} numRooms - Number of rooms to generate
    * @returns {[Array, Array, Array]} 
    * Returns:
    *  - rooms: list of generated Room objects
    *  - possibleRooms: remaining expansion candidates
    *  - wallList: list of walls for rendering
    */
    function makeMap(numRooms) {

        const rooms = [];
        const possibleRooms = [];
        const wallList = [];
        const occupied = new Set();


        /**
        * Adds a coordinate as a potential room if it is not already used.
        * 
        * @param {number} x - X-coordinate
        * @param {number} y - Y-coordinate
        * @param {string} from - Direction from which this position was reached
        */
        function addPossibleRooms(x, y, from) {
            if (!occupied.has(key(x, y)) &&
                !possibleRooms.some(p => p.x === x && p.y === y)) {
                possibleRooms.push({ x, y, from });
            }
        }

        // starting room
        const start = new Room(0, 0, Math.floor(Math.random() * 2 + 2), 'h');
        rooms.push(start);
        occupied.add(key(0, 0));

        const roomTypeList = ['h', 'h', 'h', 'h', 'h', 'm', 'm', 't']

        for (const [dir, n] of Object.entries(start.neighbors)) //add starting room exits as possible directions 
            addPossibleRooms(n.x, n.y, dir);

        while (rooms.length < numRooms && possibleRooms.length > 0) {
            const roomType = roomTypeList[Math.floor(Math.random() * roomTypeList.length)];

            const index = Math.floor(Math.random() * possibleRooms.length);
            const pos = possibleRooms.splice(index, 1)[0];

            if (occupied.has(key(pos.x, pos.y))) continue;

            const room = new Room(pos.x, pos.y, Math.floor(Math.random() * 1 + 2), roomType);

            room.exits.add(OPPOSITE[pos.from]);

            rooms.push(room);
            occupied.add(key(pos.x, pos.y));

            for (const [dir, n] of Object.entries(room.neighbors))
                addPossibleRooms(n.x, n.y, dir);
        }

        removeUnusedExits(rooms, occupied);

        for (let specRoom of rooms) {
            wallList.push(specRoom.walls);
        }

        return [rooms, possibleRooms, wallList];
    }

    /**
    * Removes exits that do not connect to valid neighboring rooms.
    * Ensures all connections between rooms are bidirectional.
    * 
    * @param {Array} rooms - List of rooms
    * @param {Set} occupied - Set of occupied coordinates
    */
    function removeUnusedExits(rooms, occupied) {
        for (const room of rooms) {
            for (const dir of [...room.exits]) { // iterate over copy
                const [dx, dy] = DIR_OFFSETS[dir];
                const nx = room.x + dx;
                const ny = room.y + dy;

                // Check if neighbor exists
                if (!occupied.has(key(nx, ny))) {
                    room.exits.delete(dir);
                    continue;
                }

                // Check if neighbor has the corresponding exit back
                const neighbor = rooms.find(r => r.x === nx && r.y === ny);
                if (!neighbor || !neighbor.exits.has(OPPOSITE[dir])) {
                    room.exits.delete(dir);
                }
            }
        }
    }


    //>>>>>>>>MAP GENERATION<<<<<<<//

    //-------DRAWING-------//

    /**
    * Draws all rooms and walls in the maze.
    * 
    * @param {Array} rooms - List of rooms to render
    * @param {Array} possibleExp - (Unused) potential expansion rooms
    * @param {Array} walls - Wall data for rendering
    */
    function drawMap(rooms, possibleExp, walls) {
        for (const room of rooms) drawRoom(room.x, room.y, SIZE, 'r', room);

        ctx.strokeStyle = "rgb(89, 255, 0)";
        ctx.lineWidth = SIZE / 20;
        for (const roomAndDirs of walls) {
            for (let i = 1; i < roomAndDirs.length; i++) {
                let x1 = roomAndDirs[0].x
                let y1 = roomAndDirs[0].y
                let dir = roomAndDirs[i];
                x1 *= SIZE;
                y1 *= SIZE;
                if (dir == 'n') {
                    x1 -= SIZE / 2;
                    y1 -= SIZE / 2;
                    let x2 = x1 + SIZE;
                    let y2 = y1;
                    ctx.beginPath();
                    ctx.moveTo(x1, y1);
                    ctx.lineTo(x2, y2);
                    ctx.stroke();
                } else if (dir == 's') {
                    x1 -= SIZE / 2;
                    y1 += SIZE / 2;
                    let x2 = x1 + SIZE;
                    let y2 = y1;
                    ctx.beginPath();
                    ctx.moveTo(x1, y1);
                    ctx.lineTo(x2, y2);
                    ctx.stroke();
                } else if (dir == 'e') {
                    x1 += SIZE / 2;
                    y1 -= SIZE / 2;
                    let x2 = x1;
                    let y2 = y1 + SIZE;
                    ctx.beginPath();
                    ctx.moveTo(x1, y1);
                    ctx.lineTo(x2, y2);
                    ctx.stroke();

                } else if (dir == 'w') {
                    x1 -= SIZE / 2;
                    y1 -= SIZE / 2;
                    let x2 = x1;
                    let y2 = y1 + SIZE;
                    ctx.beginPath();
                    ctx.moveTo(x1, y1);
                    ctx.lineTo(x2, y2);
                    ctx.stroke();
                }
            }
        }
    }

    /**
    * Draws a single room on the canvas.
    * 
    * @param {number} x - X-coordinate
    * @param {number} y - Y-coordinate
    * @param {number} size - Size of the room
    * @param {string} type - Rendering type ('r', 'er', etc.)
    * @param {Room} room - Room object containing metadata
    */
    function drawRoom(x, y, size, type, room) {
        if (type == 'r') {
            ctx.fillStyle = "rgba(134, 134, 134, 0.7)";
            if (room.type == 'e') {
                ctx.fillStyle = "red";
            }
        } else if (type == 'er') {
            ctx.fillStyle = "rgba(61, 179, 46, 0.5)";
        } else if (type == 'no') {
            ctx.fillStyle = "rgb(141, 100, 255)";
        }

        ctx.fillRect(x * size - size / 2, y * size - size / 2, size, size);
    }

    /**
    * Animates a zoom-in effect when the game starts.
    * Uses easing for smoother animation.
    * 
    * @param {number} duration - Duration of animation in milliseconds
    * @param {Function} onDone - Callback function after animation completes
    */
    function animateFall(duration = 600, onDone = () => { }) {
        const intervalTime = 16;
        const steps = Math.ceil(duration / intervalTime);
        let step = 0;

        const startSize = SIZE * 10;
        const endSize = SIZE / 4;

        const interval = setInterval(() => {
            step++;

            let t = step / steps;
            if (t > 1) t = 1;

            // Ease-out
            const eased = 1 - Math.pow(1 - t, 3);

            const currentSize = startSize - (startSize - endSize) * eased;

            // Clear + redraw
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, c.width, c.height);
            ctx.translate(transX, transY);

            drawMap(rooms, possibleRooms, wallList);
            drawFall(currentSize);

            if (step >= steps) {
                clearInterval(interval);
                onDone();
            }
        }, intervalTime);
    }

    /**
    * Draws the player with a shrinking effect and applies lighting.
    * 
    * @param {number} size - Radius of the player circle during animation
    */
    function drawFall(size) {

        // Darkness effect
        const gradient = ctx.createRadialGradient(
            charLoc[0] * SIZE,
            charLoc[1] * SIZE,
            0,
            charLoc[0] * SIZE,
            charLoc[1] * SIZE,
            SIZE * LIGHT
        );

        gradient.addColorStop(0, "rgba(0,0,0,0)");
        gradient.addColorStop(1, "rgba(0,0,0,1)");

        ctx.fillStyle = gradient;
        ctx.fillRect(
            (minX - 2.5) * SIZE,
            (minY - 2.5) * SIZE,
            (maxX - minX + 4) * SIZE,
            (maxY - minY + 4) * SIZE
        );

        ctx.beginPath();
        ctx.arc(charLoc[0] * SIZE, charLoc[1] * SIZE, size, 0, 2 * Math.PI);
        ctx.fillStyle = "rgba(38, 255, 110, 0.5)";
        ctx.fill();
    }

    /**
    * Draws the splash (start) screen.
    * 
    * @param {number} alpha - Opacity value (0 to 1)
    */
    function drawSplash(alpha) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, c.width, c.height);

        ctx.fillStyle = "black";
        ctx.fillRect(0, 0, c.width, c.height);

        ctx.globalAlpha = alpha;

        ctx.fillStyle = "white";
        ctx.textAlign = "center";
        ctx.font = `bold ${c.width / 14}px Arial`;
        ctx.fillText("Scope Creep", c.width / 2, c.height / 2.5);

        ctx.font = `bold ${c.width / 16}px Arial`;
        ctx.fillText("Tap or Press Any Key to Start", c.width / 2, c.height / 1.5);

        ctx.globalAlpha = 1;
    }

    /**
    * Draws the end screen showing score and high score.
    * 
    * @param {number} alpha - Opacity value (0 to 1)
    */
    function drawEnd(alpha) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, c.width, c.height);

        ctx.fillStyle = "black";
        ctx.fillRect(0, 0, c.width, c.height);

        ctx.globalAlpha = alpha;

        ctx.fillStyle = "white";
        ctx.textAlign = "center";
        ctx.font = `bold ${c.width / 14}px Arial`;
        ctx.fillText(`Score: ${score}`, c.width / 2, c.height / 2 - 40);

        ctx.font = `bold ${c.width / 18}px Arial`;
        ctx.fillText(`High Score: ${highScore}`, c.width / 2, c.height / 2);

        ctx.font = `bold ${c.width / 16}px Arial`;
        ctx.fillText("Tap or Press Any Key to Retry", c.width / 2, c.height / 2 + 60);

        ctx.globalAlpha = 1;
    }

    /**
    * Handles fade-in transition to the end screen.
    * Also updates and saves high score if exceeded.
    */
    function fadeEnd() {
        let alpha = 0.1;

        if (score > highScore) {
            highScore = score;
            localStorage.setItem("mazeHighScore", highScore);
        }

        let endInterval = setInterval(function () {
            if (state !== "ending") {
                clearInterval(endInterval);
                return;
            }

            drawEnd(alpha);
            alpha += 0.01;

            if (alpha >= 1) {
                alpha = 1;
                clearInterval(endInterval);

                state = "end";
            }
        }, 16);
    }

    //>>>>>>>>DRAWING<<<<<<<//

    //>>>>>>>>FUNCTIONS<<<<<<<//

});
