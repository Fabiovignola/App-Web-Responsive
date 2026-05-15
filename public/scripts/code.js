const { createApp, ref, computed, onMounted, nextTick, watch } = Vue;

// Configuración Firebase
const firebaseConfig = {
    apiKey: "AIzaSyCCasyq5zArddUnNy-8GgHAmEokAxKkuSM",
    authDomain: "liga-de-futbol-barinas.firebaseapp.com",
    databaseURL: "https://liga-de-futbol-barinas.firebaseio.com",
    projectId: "liga-de-futbol-barinas",
    storageBucket: "liga-de-futbol-barinas.appspot.com",
    messagingSenderId: "290244490519"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const database = firebase.database();

createApp({
    setup() {
        // Estado
        const currentView = ref('home');
        const isLoading = ref(true);
        const errorMessage = ref('');
        const newMessage = ref('');
        const chatContainer = ref(null);
        const games = ref([]);
        const teams = ref([]);
        const locations = ref([]);
        const selectedDay = ref(0);
        const selectedLocation = ref(null);
        const selectedTeam = ref(null);
        const chatMessages = ref({});
        const currentUser = ref(null);
        const chatListenerActive = ref(false);
        const assets = { bandera: 'ss5.png', logo: 'fl.jpg' };

        // Computed Properties
        const isAuthenticated = computed(() => !!currentUser.value);
        
        // ✅ ADMIN LOGIC
        const isAdmin = computed(() => {
            if (!currentUser.value) return false;
            const name = (currentUser.value.displayName || '').toLowerCase();
            const email = (currentUser.value.email || '').toLowerCase();
            return name === 'fabio' || name.includes('fabio') || email.includes('fabio');
        });

        const currentMatches = computed(() => {
            if (!games.value[selectedDay.value]) return [];
            return games.value[selectedDay.value].partidos || [];
        });

        const teamMatches = computed(() => {
            if (!selectedTeam.value || !games.value.length) return [];
            const matches = [];
            games.value.forEach((game, dayIndex) => {
                if (!game.partidos) return;
                game.partidos.forEach(match => {
                    if (match.E1 === selectedTeam.value.nombre || match.E2 === selectedTeam.value.nombre) {
                        matches.push({
                            ...match,
                            jornada: dayIndex + 1,
                            fecha: game.Fecha,
                            esLocal: match.E1 === selectedTeam.value.nombre,
                            rival: match.E1 === selectedTeam.value.nombre ? match.E2 : match.E1
                        });
                    }
                });
            });
            return matches;
        });

        // Métodos
        const navigateTo = (view) => {
            currentView.value = view;
            window.scrollTo({ top: 0, behavior: 'smooth' });
        };

        const selectGameDay = (index) => {
            selectedDay.value = index;
            navigateTo('matchDetails');
        };

        const showTeamInfo = (teamIndex) => {
            selectedTeam.value = teams.value[teamIndex];
            navigateTo('teamDetails');
        };

        const showLocationMap = (locationIndex) => {
            selectedLocation.value = locations.value[locationIndex];
            navigateTo('map');
        };

        const fetchData = async () => {
            try {
                isLoading.value = true;
                const response = await fetch('https://www.myjsons.com/v/a6e85072');
                if (!response.ok) throw new Error('Error HTTP');
                const data = await response.json();
                games.value = data.games || [];
                teams.value = data.teams || [];
                locations.value = data.ubicacion || [];
            } catch (error) {
                console.error(error);
                errorMessage.value = 'Error cargando datos';
            } finally {
                isLoading.value = false;
            }
        };

        // ✅ CLEAR ALL MESSAGES (ADMIN)
        const clearAllMessages = async () => {
            if (!confirm('¿Borrar TODOS los mensajes? Esta acción no se puede deshacer.')) return;
            try {
                isLoading.value = true;
                await database.ref('chat').remove();
                chatMessages.value = {};
                errorMessage.value = 'Chat limpiado correctamente';
                setTimeout(() => errorMessage.value = '', 2000);
            } catch (err) {
                console.error(err);
                errorMessage.value = 'Error al limpiar chat';
            } finally {
                isLoading.value = false;
            }
        };

        const handleLogin = async () => {
            if (currentUser.value) { navigateTo('chat'); return; }
            try {
                const provider = new firebase.auth.GoogleAuthProvider();
                const result = await auth.signInWithPopup(provider);
                currentUser.value = result.user;
                navigateTo('chat');
            } catch (e) { errorMessage.value = 'Error de login'; }
        };

        const handleLogout = async () => {
            await auth.signOut();
            currentUser.value = null;
            chatMessages.value = {};
            chatListenerActive.value = false;
            navigateTo('home');
        };

        const setupChatListener = () => {
            if (!currentUser.value || chatListenerActive.value) return;
            const chatRef = database.ref('chat').limitToLast(50);
            chatRef.on('value', (snap) => {
                const data = snap.val() || {};
                const processed = {};
                Object.entries(data).forEach(([key, msg]) => {
                    processed[key] = {
                        name: msg.name || 'Anónimo',
                        message: msg.message || '',
                        userId: msg.userId || '',
                        timestamp: msg.timestamp || Date.now(),
                        photoURL: msg.photoURL || '',
                        isCurrentUser: msg.userId === currentUser.value?.uid
                    };
                });
                chatMessages.value = processed;
                nextTick(() => {
                    if (chatContainer.value) chatContainer.value.scrollTop = chatContainer.value.scrollHeight;
                });
                chatListenerActive.value = true;
            });
        };

        const sendMessage = async () => {
            const text = newMessage.value.trim();
            if (!text || !currentUser.value) return;
            try {
                await database.ref('chat').push({
                    name: currentUser.value.displayName || 'Anónimo',
                    message: text,
                    userId: currentUser.value.uid,
                    timestamp: Date.now(),
                    photoURL: currentUser.value.photoURL || ''
                });
                newMessage.value = '';
            } catch (e) { errorMessage.value = 'Error enviando'; }
        };

        const formatTime = (ts) => ts ? new Date(ts).toLocaleTimeString('es-VE', {hour:'2-digit', minute:'2-digit'}) : '';

        // Lifecycle
        onMounted(async () => {
            auth.onAuthStateChanged((user) => {
                currentUser.value = user;
                if (user && currentView.value === 'chat') setupChatListener();
            });
            await fetchData();
        });

        watch(currentView, (newView) => {
            if (newView === 'chat' && currentUser.value) setupChatListener();
        });

        return {
            currentView, isLoading, errorMessage, newMessage, chatContainer,
            games, teams, locations, chatMessages, assets,
            selectedDay, selectedLocation, selectedTeam,
            currentMatches, teamMatches,
            currentUser, isAuthenticated, isAdmin,
            navigateTo, selectGameDay, showTeamInfo, showLocationMap,
            handleLogin, handleLogout, sendMessage, formatTime, clearAllMessages
        };
    }
}).mount('#app');