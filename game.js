// Canvas setup
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

// Game state
const game = {
    playerPoints: 0, // Puntos en el juego actual: 0, 15, 30, 40
    comPoints: 0,
    playerGames: 0, // Games ganados
    comGames: 0,
    state: 'playing', // 'playing' o 'point_scored'
    serveFromRight: true, // Alternar saque: derecha/izquierda
    message: null, // Mensaje del árbitro
    messageTimer: 0, // Timer para mostrar el mensaje
    needsReset: false, // Si necesita resetear después del mensaje
    serveFaults: 0 // Contador de faltas en el saque (0, 1, o reset)
};

// Court bounds (límites de la pista)
const courtBounds = {
    left: 180,
    right: 620,
    top: 80,
    bottom: 560
};

// Load sprites
const sprites = {
    court: new Image(),
    player: {
        idle: new Image(),
        hit1: new Image(),
        hit2: new Image(),
        serve1: new Image(),
        serve2: new Image(),
        serve3: new Image()
    },
    enemy: {
        idle: new Image(),
        hit1: new Image(),
        hit2: new Image()
    },
    messages: {
        punto: new Image(),
        falta: new Image(),
        fuera: new Image(),
        doble_falta: new Image()
    }
};

sprites.court.src = 'tennis-sprites/campo.png';
sprites.player.idle.src = 'tennis-sprites/idle1.png';
sprites.player.hit1.src = 'tennis-sprites/golpeo1.png';
sprites.player.hit2.src = 'tennis-sprites/golpeo2.png';
sprites.player.serve1.src = 'tennis-sprites/saque1.png';
sprites.player.serve2.src = 'tennis-sprites/saque2.png';
sprites.player.serve3.src = 'tennis-sprites/saque3.png';
sprites.enemy.idle.src = 'tennis-sprites/enemy-idle.png';
sprites.enemy.hit1.src = 'tennis-sprites/enemy-golpeo1.png';
sprites.enemy.hit2.src = 'tennis-sprites/enemy-golpeo2.png';
sprites.messages.punto.src = 'tennis-sprites/punto.png';
sprites.messages.falta.src = 'tennis-sprites/falta.png';
sprites.messages.fuera.src = 'tennis-sprites/fuera.png';
sprites.messages.doble_falta.src = 'tennis-sprites/doble_falta.png';

// Player
const player = {
    x: 400,
    y: 520, // Más abajo, en la línea de fondo
    speed: 4,
    state: 'ready_to_serve', // Listo para sacar, esperando espacio
    animFrame: 0,
    animCounter: 0,
    scale: 2.5,
    spacePressed: false, // Para controlar si ya golpeó
    servePower: 0, // Fuerza del saque (0-100)
    chargingServe: false // Si está cargando el saque
};

// Computer
const computer = {
    x: 400,
    y: 120, // Más arriba, al fondo de la pista
    speed: 3,
    state: 'idle',
    animFrame: 0,
    animCounter: 0,
    scale: 2.5
};

// Ball
const ball = {
    x: 400,
    y: 520, // Empieza con el jugador
    speedX: 0,
    speedY: 0,
    height: 20,
    gravity: 0.3, // Gravedad reducida para que vaya más lento
    velocityY: 0,
    active: false, // No se mueve hasta el saque
    isServe: false, // Si es true, es un saque activo
    hasBouncedOnce: false, // Para verificar el primer bote del saque
    bounces: 0, // Contador de botes en el mismo campo
    lastBounceSide: null, // 'player' o 'computer' - en qué campo botó
    framesSinceLastBounce: 0 // Frames desde el último bote válido
};

// Controls
const keys = {};
window.addEventListener('keydown', (e) => keys[e.key] = true);
window.addEventListener('keyup', (e) => keys[e.key] = false);

// Draw court
function drawCourt() {
    if (sprites.court.complete) {
        const scale = 2.5;
        const w = sprites.court.width * scale;
        const h = sprites.court.height * scale;
        ctx.drawImage(sprites.court, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    } else {
        ctx.fillStyle = '#2d8f2d';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
}

// Update player
function updatePlayer() {
    // Control de ESPACIO para sacar o golpear
    if (keys[' ']) {
        // Esperando para sacar - CARGAR FUERZA
        if (player.state === 'ready_to_serve') {
            player.chargingServe = true;
            // Incrementar fuerza (0-100)
            player.servePower = Math.min(player.servePower + 2, 100);
        }
        // Durante el juego - golpea la pelota
        else if (player.state === 'idle' && !player.spacePressed) {
            player.state = 'hitting';
            player.animCounter = 0;
            player.animFrame = 0;
            player.spacePressed = true;
            hitBall(player);
        }
    } else {
        // Al SOLTAR ESPACIO - ejecutar saque con la fuerza acumulada
        if (player.chargingServe && player.state === 'ready_to_serve') {
            player.state = 'serving';
            player.animCounter = 0;
            player.animFrame = 0;
            player.chargingServe = false;
        }
        player.spacePressed = false; // Reset cuando suelta la tecla
    }

    // Animación de saque
    if (player.state === 'serving') {
        player.animCounter++;
        if (player.animCounter > 12) {
            player.animCounter = 0;
            player.animFrame++;
            if (player.animFrame >= 3) {
                player.state = 'idle';
                player.animFrame = 0;
                // Lanzar pelota después del saque - DIAGONAL CRUZADO
                ball.active = true;
                ball.isServe = true; // Marcar como saque
                ball.hasBouncedOnce = false;

                // Calcular velocidad según la FUERZA del saque (mínimo 50% para llegar)
                const powerFactor = Math.max(player.servePower / 100, 0.5);

                // SAQUE DIAGONAL CRUZADO: apuntar a la esquina diagonal opuesta
                let targetX, targetY;
                if (game.serveFromRight) {
                    // Desde derecha (X=520) → izquierda del rival (X=280)
                    targetX = 280;
                } else {
                    // Desde izquierda (X=280) → derecha del rival (X=520)
                    targetX = 520;
                }
                targetY = 180; // Posición Y en campo del rival

                // Calcular trayectoria diagonal
                const deltaX = targetX - ball.x;
                const deltaY = targetY - ball.y;
                const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);

                // Normalizar y aplicar velocidad
                const speed = 8 * powerFactor;
                ball.speedX = (deltaX / distance) * speed;
                ball.speedY = (deltaY / distance) * speed;
                ball.velocityY = -8 * powerFactor; // Altura del golpe
                ball.height = 25;

                // Resetear fuerza
                player.servePower = 0;
            }
        }
    }

    // Animación de golpeo
    if (player.state === 'hitting') {
        player.animCounter++;
        if (player.animCounter > 10) {
            player.animCounter = 0;
            player.animFrame++;
            if (player.animFrame >= 2) {
                player.state = 'idle';
                player.animFrame = 0;
            }
        }
    }

    // Movimiento horizontal
    if (keys['ArrowLeft'] || keys['a']) player.x -= player.speed;
    if (keys['ArrowRight'] || keys['d']) player.x += player.speed;

    // Movimiento vertical (solo después de sacar)
    if (player.state !== 'ready_to_serve' && player.state !== 'serving') {
        if (keys['ArrowUp'] || keys['w']) player.y -= player.speed;
        if (keys['ArrowDown'] || keys['s']) player.y += player.speed;
    }

    // LÍMITES DE MOVIMIENTO
    if (player.state === 'ready_to_serve' || player.state === 'serving') {
        // Durante el saque, NO puede cruzar la línea central (X=400)
        if (game.serveFromRight) {
            // Sacando desde la derecha - solo puede estar en el lado derecho
            player.x = Math.max(400, Math.min(player.x, 600));
        } else {
            // Sacando desde la izquierda - solo puede estar en el lado izquierdo
            player.x = Math.max(200, Math.min(player.x, 400));
        }
    } else {
        // Después del saque, puede moverse por todo el campo
        player.x = Math.max(200, Math.min(player.x, 600));
    }

    player.y = Math.max(320, Math.min(player.y, 540));
}

// Update computer - IA mejorada
function updateComputer() {
    // Si el jugador está sacando, posicionarse en la diagonal opuesta
    if (player.state === 'ready_to_serve' || player.state === 'serving') {
        const targetX = game.serveFromRight ? 280 : 520; // Esquina diagonal opuesta
        if (Math.abs(computer.x - targetX) > 5) {
            computer.x += (targetX - computer.x) * 0.1; // Moverse suavemente a la posición
        }
    } else if (ball.active) {
        // Durante el juego - IA mejorada: predecir dónde caerá la pelota
        if (ball.speedY < 0) {
            // Pelota viene hacia el computer - seguir la X de la pelota
            const predictedX = ball.x + ball.speedX * 10; // Predicción simple
            const targetX = Math.max(200, Math.min(predictedX, 600));

            if (computer.x < targetX - 15) computer.x += computer.speed;
            else if (computer.x > targetX + 15) computer.x -= computer.speed;
        }
    }

    // REGLA DEL SAQUE: El computer NO puede golpear hasta que la bola bote
    if (ball.isServe && !ball.hasBouncedOnce) {
        // Durante el saque, simplemente esperar - NO golpear
        computer.x = Math.max(200, Math.min(computer.x, 600));
        return;
    }

    const dist = Math.sqrt((ball.x - computer.x) ** 2 + (ball.y - computer.y) ** 2);

    // PREDICCIÓN DE TRAYECTORIA: Solo dejar pasar bolas que CLARAMENTE van muy fuera
    if (ball.active && ball.y < 300 && ball.height > 0) {
        // Copiar estado actual de la bola
        let simX = ball.x;
        let simY = ball.y;
        let simSpeedX = ball.speedX;
        let simSpeedY = ball.speedY;
        let simHeight = ball.height;
        let simVelocityY = ball.velocityY;

        // Simular física hasta el primer bote (máximo 150 frames)
        let bounceX = simX;
        let bounceY = simY;
        let foundBounce = false;

        for (let i = 0; i < 150; i++) {
            simX += simSpeedX;
            simY += simSpeedY;
            simVelocityY += ball.gravity;
            simHeight -= simVelocityY;

            // Detectar el bote
            if (simHeight <= 0) {
                bounceX = simX;
                bounceY = simY;
                foundBounce = true;
                break;
            }
        }

        // Solo dejar pasar si está MUY fuera (margen de 30px)
        if (foundBounce) {
            const veryOutOfBounds = bounceX < courtBounds.left - 30 ||
                                    bounceX > courtBounds.right + 30 ||
                                    bounceY < courtBounds.top - 30 ||
                                    bounceY > courtBounds.bottom + 30;

            if (veryOutOfBounds) {
                // CLARAMENTE fuera - dejar pasar
                console.log(`Computer predice MUY fuera en (${Math.round(bounceX)}, ${Math.round(bounceY)}) - deja pasar`);
                computer.x = Math.max(200, Math.min(computer.x, 600));
                return;
            }
        }
    }

    // Golpear cuando la pelota esté cerca y en el campo del computer
    if (dist < 50 && ball.y < 250 && ball.height < 50 && computer.state === 'idle') {
        computer.state = 'hitting';
        computer.animCounter = 0;
        computer.animFrame = 0;

        // Devolver la pelota hacia el campo del jugador
        const angle = Math.atan2(ball.y - computer.y, ball.x - computer.x);
        const speed = 3; // Muy reducido
        ball.speedX = Math.cos(angle) * speed;
        ball.speedY = -ball.speedY; // Invertir dirección Y para devolver
        ball.velocityY = -4; // Muy reducido
        ball.height = 20;

        // Resetear contador de botes al golpear
        ball.bounces = 0;
        ball.lastBounceSide = null;
        ball.framesSinceLastBounce = 0;
    }

    if (computer.state === 'hitting') {
        computer.animCounter++;
        if (computer.animCounter > 10) {
            computer.animCounter = 0;
            computer.animFrame++;
            if (computer.animFrame >= 2) {
                computer.state = 'idle';
                computer.animFrame = 0;
            }
        }
    }

    computer.x = Math.max(200, Math.min(computer.x, 600));
}

// Update ball
function updateBall() {
    // Solo actualizar si la pelota está activa
    if (!ball.active) {
        // La pelota sigue al jugador antes del saque
        ball.x = player.x;
        ball.y = player.y;
        return;
    }

    ball.x += ball.speedX;
    ball.y += ball.speedY;
    ball.velocityY += ball.gravity;
    ball.height -= ball.velocityY;

    // Incrementar contador de frames desde el último bote
    ball.framesSinceLastBounce++;

    // DETECCIÓN TEMPRANA: Si la pelota está muy fuera de los límites (incluso en el aire)
    const wayOutOfBounds = ball.x < courtBounds.left - 50 ||
                          ball.x > courtBounds.right + 50 ||
                          ball.y < courtBounds.top - 50 ||
                          ball.y > courtBounds.bottom + 50;

    if (wayOutOfBounds && !ball.isServe) {
        // Pelota muy fuera - punto para el contrario
        if (ball.y < 300) {
            awardPoint('computer'); // Se fue muy fuera en campo rival
        } else {
            awardPoint('player'); // Se fue muy fuera en campo jugador
        }
        showMessage('fuera'); // Mostrar mensaje (esto pausará y resetará después)
        return;
    }

    // Bote de la pelota
    if (ball.height <= 0) {
        ball.height = 0;
        ball.velocityY = -ball.velocityY * 0.7;

        // Determinar en qué campo cayó (línea central en Y = 300)
        const currentSide = ball.y < 300 ? 'computer' : 'player';
        const inBounds = ball.x > courtBounds.left && ball.x < courtBounds.right &&
                        ball.y > courtBounds.top && ball.y < courtBounds.bottom;

        // REGLA DEL SAQUE: Primer bote debe ser en campo del rival
        if (ball.isServe && !ball.hasBouncedOnce) {
            ball.hasBouncedOnce = true;

            // Verificar si el primer bote fue en el campo del rival Y dentro de límites
            const inRivalCourt = ball.y < 300 && ball.y > courtBounds.top;

            if (!inRivalCourt || !inBounds) {
                // FALTA DE SAQUE
                game.serveFaults++;
                console.log(`Falta de saque! (${game.serveFaults}/2)`);

                if (game.serveFaults >= 2) {
                    // DOBLE FALTA - Punto para el rival
                    console.log('DOBLE FALTA - Punto para el rival!');
                    awardPoint('computer');
                    showMessage('doble_falta');
                    game.serveFaults = 0; // Reset faltas
                } else {
                    // Primera falta - solo mostrar mensaje, NO dar punto
                    showMessage('falta');
                }
                return;
            } else {
                // Saque válido - ya no es un saque
                ball.isServe = false;
                ball.lastBounceSide = currentSide;
                ball.bounces = 1;
                game.serveFaults = 0; // Reset faltas en saque exitoso
            }
            return;
        }

        // PELOTA FUERA DE LÍMITES
        if (!inBounds) {
            // Cayó fuera - punto para el contrario
            if (currentSide === 'computer') {
                awardPoint('player'); // Se fue en campo del rival
            } else {
                awardPoint('computer'); // Se fue en campo del jugador
            }
            showMessage('fuera'); // Mostrar mensaje (esto pausará y resetará después)
            return;
        }

        // REGLA DE DOBLE BOTE: Solo contar si ha pasado tiempo suficiente (60 frames = 1 segundo)
        // Esto evita contar "micro-botes" y da tiempo al jugador para reaccionar
        const MIN_FRAMES_BETWEEN_BOUNCES = 60;

        if (ball.framesSinceLastBounce >= MIN_FRAMES_BETWEEN_BOUNCES) {
            // Bote válido - suficiente tiempo ha pasado
            if (ball.lastBounceSide === currentSide) {
                ball.bounces++;
                console.log(`Bote VÁLIDO ${ball.bounces} en campo ${currentSide} (frames desde último bote: ${ball.framesSinceLastBounce})`);

                if (ball.bounces >= 2) {
                    // Doble bote en el mismo campo - punto para el contrario
                    console.log('DOBLE BOTE - Punto!');
                    if (currentSide === 'player') {
                        awardPoint('computer'); // Botó 2 veces en campo del jugador
                    } else {
                        awardPoint('player'); // Botó 2 veces en campo del rival
                    }
                    showMessage('punto'); // Mostrar mensaje (esto pausará y resetará después)
                    return;
                }
            } else {
                // Cambió de campo o es el primer bote
                console.log(`Primer bote o cambio de campo: ${ball.lastBounceSide} → ${currentSide} (frames: ${ball.framesSinceLastBounce})`);
                ball.lastBounceSide = currentSide;
                ball.bounces = 1;
            }

            // Reset contador de frames después de un bote válido
            ball.framesSinceLastBounce = 0;
        } else {
            // Bote muy rápido - ignorar (micro-bote)
            console.log(`Micro-bote ignorado en ${currentSide} (solo ${ball.framesSinceLastBounce} frames, necesita ${MIN_FRAMES_BETWEEN_BOUNCES})`);
        }
    }
}

// Hit ball
function hitBall(entity) {
    const dist = Math.sqrt((ball.x - entity.x) ** 2 + (ball.y - entity.y) ** 2);
    if (dist < 40 && ball.height < 30) {
        const angle = Math.atan2(ball.y - entity.y, ball.x - entity.x);
        const speed = 3; // Muy reducido
        ball.speedX = Math.cos(angle) * speed;
        ball.speedY = Math.sin(angle) * speed;
        ball.velocityY = -4; // Muy reducido
        ball.height = 20;

        // Ya no es un saque si golpeas la pelota
        ball.isServe = false;

        // Resetear contador de botes al golpear
        ball.bounces = 0;
        ball.lastBounceSide = null;
        ball.framesSinceLastBounce = 0;
    }
}

// Award point - Sistema de puntos de tenis
function awardPoint(winner) {
    if (winner === 'player') {
        if (game.playerPoints === 0) game.playerPoints = 15;
        else if (game.playerPoints === 15) game.playerPoints = 30;
        else if (game.playerPoints === 30) game.playerPoints = 40;
        else if (game.playerPoints === 40) {
            // Ganó el game
            game.playerGames++;
            game.playerPoints = 0;
            game.comPoints = 0;
        }
    } else {
        if (game.comPoints === 0) game.comPoints = 15;
        else if (game.comPoints === 15) game.comPoints = 30;
        else if (game.comPoints === 30) game.comPoints = 40;
        else if (game.comPoints === 40) {
            // Ganó el game
            game.comGames++;
            game.playerPoints = 0;
            game.comPoints = 0;
        }
    }

    // Resetear faltas cuando se gana un punto completo
    game.serveFaults = 0;

    updateScore();
}

// Reset ball
function resetBall() {
    // Volver al estado inicial de saque
    player.state = 'ready_to_serve';

    // Posicionar jugador según el lado del saque
    player.x = game.serveFromRight ? 520 : 280; // Derecha o izquierda
    player.y = 520;

    ball.x = player.x;
    ball.y = player.y;
    ball.speedX = 0;
    ball.speedY = 0;
    ball.height = 20;
    ball.velocityY = 0;
    ball.active = false;
    ball.isServe = false;
    ball.hasBouncedOnce = false;
    ball.bounces = 0;
    ball.lastBounceSide = null;
    ball.framesSinceLastBounce = 0;

    // IMPORTANTE: NO resetear faltas aquí si es solo primera falta
    // Las faltas solo se resetean cuando se gana/pierde el punto completo
    // o cuando se hace un saque exitoso

    // Alternar lado del saque para el próximo punto
    game.serveFromRight = !game.serveFromRight;
}

// Draw player
function drawPlayer(entity, isComputer) {
    const spriteSet = isComputer ? sprites.enemy : sprites.player;
    let sprite = spriteSet.idle;

    // Seleccionar sprite según el estado
    if (!isComputer) {
        if (entity.state === 'ready_to_serve') {
            // Parado esperando para sacar
            sprite = spriteSet.idle;
        } else if (entity.state === 'serving') {
            // Animación de saque
            if (entity.animFrame === 0) sprite = spriteSet.serve1;
            else if (entity.animFrame === 1) sprite = spriteSet.serve2;
            else sprite = spriteSet.serve3;
        } else if (entity.state === 'hitting') {
            sprite = entity.animFrame === 0 ? spriteSet.hit1 : spriteSet.hit2;
        }
    } else {
        // Computer solo golpea
        if (entity.state === 'hitting') {
            sprite = entity.animFrame === 0 ? spriteSet.hit1 : spriteSet.hit2;
        }
    }

    if (sprite && sprite.complete) {
        const w = sprite.width * entity.scale;
        const h = sprite.height * entity.scale;
        ctx.drawImage(sprite, entity.x - w / 2, entity.y - h / 2, w, h);
    } else {
        ctx.fillStyle = isComputer ? '#ff6b6b' : '#4ecdc4';
        ctx.fillRect(entity.x - 10, entity.y - 15, 20, 30);
    }
}

// Draw ball
function drawBall() {
    const shadowSize = Math.max(5, 12 - ball.height / 3);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y + 5, shadowSize, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffff00';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - ball.height, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.beginPath();
    ctx.arc(ball.x - 2, ball.y - ball.height - 2, 3, 0, Math.PI * 2);
    ctx.fill();
}

// Update score
function updateScore() {
    document.getElementById('playerScore').textContent = `${game.playerGames} (${game.playerPoints})`;
    document.getElementById('comScore').textContent = `${game.comGames} (${game.comPoints})`;
}

// Draw score on canvas - estilo NES Tennis
function drawScore() {
    const boxX = 20;
    const boxY = 60;
    const boxWidth = 160; // Más ancho para los puntos
    const boxHeight = 80;

    // Recuadro blanco de fondo
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(boxX, boxY, boxWidth, boxHeight);

    // Borde negro
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    ctx.strokeRect(boxX, boxY, boxWidth, boxHeight);

    // Texto negro dentro del recuadro
    ctx.fillStyle = '#000000';
    ctx.font = 'bold 16px "Courier New", monospace';

    // COM - Games (Puntos)
    ctx.fillText('Com', boxX + 10, boxY + 25);
    ctx.fillText(`${game.comGames} (${game.comPoints})`, boxX + 60, boxY + 25);

    // YOU - Games (Puntos)
    ctx.fillText('You', boxX + 10, boxY + 55);
    ctx.fillText(`${game.playerGames} (${game.playerPoints})`, boxX + 60, boxY + 55);
}

// Draw power meter (medidor de fuerza del saque)
function drawPowerMeter() {
    if (player.state === 'ready_to_serve' && player.chargingServe) {
        const meterX = player.x - 50;
        const meterY = player.y - 60;
        const meterWidth = 100;
        const meterHeight = 10;

        // Fondo del medidor
        ctx.fillStyle = '#333333';
        ctx.fillRect(meterX, meterY, meterWidth, meterHeight);

        // Barra de fuerza (verde a rojo según potencia)
        const powerWidth = (player.servePower / 100) * meterWidth;
        const hue = (player.servePower / 100) * 120; // 0 = rojo, 120 = verde
        ctx.fillStyle = `hsl(${hue}, 100%, 50%)`;
        ctx.fillRect(meterX, meterY, powerWidth, meterHeight);

        // Borde
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.strokeRect(meterX, meterY, meterWidth, meterHeight);

        // Texto "POWER"
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px "Courier New", monospace';
        ctx.fillText('POWER', meterX, meterY - 5);
    }
}

// Show message (punto, falta, fuera, etc)
function showMessage(type) {
    game.message = type;
    game.messageTimer = 90; // Mostrar por 90 frames (~1.5 segundos)
    game.state = 'point_scored'; // Congelar el juego
    game.needsReset = true;
}

// Draw referee message
function drawMessage() {
    if (game.messageTimer > 0) {
        game.messageTimer--;

        let messageSprite;
        switch(game.message) {
            case 'punto':
                messageSprite = sprites.messages.punto;
                break;
            case 'falta':
                messageSprite = sprites.messages.falta;
                break;
            case 'fuera':
                messageSprite = sprites.messages.fuera;
                break;
            case 'doble_falta':
                messageSprite = sprites.messages.doble_falta;
                break;
        }

        if (messageSprite && messageSprite.complete) {
            // Posición del árbitro (derecha de la cancha, arriba)
            const refereeX = 670; // A la derecha de la pista
            const refereeY = 200; // Altura del árbitro

            const scale = 2.5;
            const w = messageSprite.width * scale;
            const h = messageSprite.height * scale;

            // Posicionar mensaje encima del árbitro
            const x = refereeX - w / 2;
            const y = refereeY - h - 20; // 20px encima del árbitro

            // Solo el sprite (ya tiene su propio fondo)
            ctx.drawImage(messageSprite, x, y, w, h);
        }
    } else if (game.needsReset) {
        // Mensaje terminó - ahora resetear posiciones
        game.needsReset = false;
        game.state = 'playing';
        resetBall();
    }
}

// Game loop
function gameLoop() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    drawCourt();
    drawScore(); // Dibujar puntuación en el canvas
    drawPlayer(computer, true);
    drawBall();
    drawPlayer(player, false);
    drawPowerMeter(); // Medidor de fuerza del saque
    drawMessage(); // Mensajes del árbitro

    // Solo actualizar si el juego está activo (no congelado por mensaje)
    if (game.state === 'playing') {
        updatePlayer();
        updateComputer();
        updateBall();
    }

    requestAnimationFrame(gameLoop);
}

gameLoop();
