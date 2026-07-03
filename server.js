const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: '*' }
});

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

// ═══════════════════════════════════════
// GAME DATA
// ═══════════════════════════════════════
const PARTICIPANTES = [
    'Jorge M','Jhon J','Tato','JK','Juanpa','Gina','Sharon','Catalina',
    'Javier','Pipe','Cesar','Alejo','Santi','Carlitos','Clarita',
    'Mao','Yuyu','Matías','Cuñado','Jaime','Gaby','Lauris',
    'Alexandra','Juan Cami','Juanes'
];

const SITUACIONES = [
    {n:1,d:'Primer saque de esquina'},{n:2,d:'Primera falta'},{n:3,d:'Primer fuera de lugar'},
    {n:4,d:'Primer saque de meta'},{n:5,d:'Primer saque de banda'},{n:6,d:'Primer remate al arco'},
    {n:7,d:'Primer remate desviado'},{n:8,d:'Segundo saque de esquina'},{n:9,d:'Segunda falta'},
    {n:10,d:'Segundo fuera de lugar'},{n:11,d:'Segundo saque de meta'},{n:12,d:'Segundo saque de banda'},
    {n:13,d:'Segundo remate al arco'},{n:14,d:'Segundo remate desviado'},{n:15,d:'Tercer saque de esquina'},
    {n:16,d:'1er saque de esquina — 2do tiempo'},{n:17,d:'1era falta — 2do tiempo'},
    {n:18,d:'1er saque de meta — 2do tiempo'},{n:19,d:'1er saque de banda — 2do tiempo'},
    {n:20,d:'1er remate al arco — 2do tiempo'},{n:21,d:'1er remate desviado — 2do tiempo'},
    {n:22,d:'1er fuera de lugar — 2do tiempo'},{n:23,d:'2do saque de esquina — 2do tiempo'},
    {n:24,d:'2da falta — 2do tiempo'},{n:25,d:'2do saque de meta — 2do tiempo'}
];



// ═══════════════════════════════════════
// GAME STATE (in-memory)
// ═══════════════════════════════════════
let gameState = {
    active: false,
    isSpinning: false,
    participants: PARTICIPANTES.map(name => ({ name, alive: true })),
    eliminations: [],
    situacionesDone: [],
    score: { col: 0, gha: 0 }
};

function resetGame() {
    gameState = {
        active: false,
        isSpinning: false,
        participants: PARTICIPANTES.map(name => ({ name, alive: true })),
        eliminations: [],
        situacionesDone: [],
        score: { col: 0, gha: 0 }
    };
}

// ═══════════════════════════════════════
// SOCKET.IO
// ═══════════════════════════════════════
io.on('connection', (socket) => {
    console.log(`🔌 Nuevo participante conectado (${io.engine.clientsCount} total)`);

    // Send current state to new connection
    socket.emit('gameState', gameState);



    // ── ADMIN: Start game ──
    socket.on('startGame', () => {
        gameState.active = true;
        gameState.isSpinning = false;
        gameState.participants = PARTICIPANTES.map(name => ({ name, alive: true }));
        gameState.eliminations = [];
        gameState.situacionesDone = [];
        gameState.score = { col: 0, gha: 0 };
        io.emit('gameState', gameState);
        console.log('🎱 ¡Juego iniciado!');
    });

    // ── ADMIN: Update score ──
    socket.on('updateScore', (newScore) => {
        gameState.score = newScore;
        io.emit('gameState', gameState);
    });

    // ── ADMIN: Activate situation ──
    socket.on('activateSituation', (num) => {

        if (!gameState.active) return;
        if (gameState.isSpinning) return; // Prevent double spin
        if (gameState.situacionesDone.includes(num)) return;

        const sit = SITUACIONES.find(s => s.n === num);
        if (!sit) return;

        const alive = gameState.participants.filter(p => p.alive);
        if (alive.length <= 1) return;

        // Random selection
        const randomIdx = Math.floor(Math.random() * alive.length);
        const eliminado = alive[randomIdx];

        // Update state
        const pIdx = gameState.participants.findIndex(p => p.name === eliminado.name);
        gameState.participants[pIdx].alive = false;

        const now = new Date();
        const elimRecord = {
            num: num,
            desc: sit.d,
            participante: eliminado.name,
            time: now.toLocaleString('es-CO', { hour:'2-digit', minute:'2-digit' }),
            timestamp: Date.now(),
            order: gameState.eliminations.length
        };
        gameState.eliminations.push(elimRecord);
        gameState.situacionesDone.push(num);

        const remaining = gameState.participants.filter(p => p.alive).length;

        console.log(`❌ Situación #${num}: ${eliminado.name} eliminado (quedan ${remaining})`);

        gameState.isSpinning = true;
        io.emit('gameState', gameState); // Emit immediately to lock admin UI

        // Broadcast spin to ALL clients (including admin)
        io.emit('spin', {
            situacionNum: num,
            situacionDesc: sit.d,
            eliminado: eliminado.name,
            remaining: remaining,
            aliveNames: alive.map(p => p.name),
            timestamp: Date.now()
        });

        // Unlock after 22 seconds (spin + card duration)
        setTimeout(() => {
            gameState.isSpinning = false;
            io.emit('gameState', gameState);

            // Check for winner
            if (remaining === 1) {
                const winner = gameState.participants.find(p => p.alive);
                io.emit('winner', { name: winner.name });
                console.log(`🏆 ¡CAMPEÓN: ${winner.name}!`);
            }
        }, 22000);
    });

    // ── ADMIN: Reset ──
    socket.on('resetGame', () => {

        resetGame();
        io.emit('gameState', gameState);
        console.log('🔄 Juego reiniciado');
    });

    socket.on('disconnect', () => {
        console.log(`📤 Participante desconectado (${io.engine.clientsCount} total)`);
    });
});

// ═══════════════════════════════════════
// START SERVER
// ═══════════════════════════════════════
const PORT = 4000;
server.listen(PORT, '0.0.0.0', () => {
    console.log('');
    console.log('══════════════════════════════════════════');
    console.log('  🎱🏆 LOTERÍA MUNDIALISTA 2026 🏆🎱');
    console.log('  🇨🇴 Colombia vs Ghana 🇬🇭');
    console.log('══════════════════════════════════════════');
    console.log(`  🌐 Servidor: http://localhost:${PORT}`);
    console.log(`  📱 Participantes: http://localhost:${PORT}`);
    console.log(`  🎮 Admin: http://localhost:${PORT}/admin.html`);
    console.log('══════════════════════════════════════════');
    console.log('');
});
