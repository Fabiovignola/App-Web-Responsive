const { createApp, ref, computed, onMounted, nextTick, watch } = Vue;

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
        const assets = { bandera: './ss5.png', logo: './fl.jpg' };

        // ✅ FUNCIÓN CORREGIDA CON DELAYS
        const scrollToBottom = () => {
            console.log('📜 Iniciando scroll...');

            nextTick(() => {
                setTimeout(() => {
                    if (chatContainer.value) {
                        // Debug
                        console.log('📊 Altura total:', chatContainer.value.scrollHeight);
                        console.log('📊 Altura visible:', chatContainer.value.clientHeight);

                        // Método 1: Scroll directo al máximo
                        const scrollHeight = chatContainer.value.scrollHeight;
                        chatContainer.value.scrollTop = scrollHeight;

                        console.log('✅ Scroll a posición:', scrollHeight);

                        // Método 2: Si no funcionó, usar scrollIntoView
                        setTimeout(() => {
                            if (chatContainer.value.scrollTop < scrollHeight - 100) {
                                const messages = chatContainer.value.querySelectorAll('.chat-bubble');
                                if (messages.length > 0) {
                                    const lastMsg = messages[messages.length - 1];
                                    lastMsg.scrollIntoView({ behavior: 'smooth', block: 'end' });
                                    console.log('✅ Usando scrollIntoView');
                                }
                            }
                        }, 200);
                    }
                }, 150);

                // Reintento
                setTimeout(() => {
                    if (chatContainer.value) {
                        chatContainer.value.scrollTop = chatContainer.value.scrollHeight;
                        console.log('🔄 Reintento scroll');
                    }
                }, 400);
            });
        };

        const isAuthenticated = computed(() => !!currentUser.value);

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
                games.value = [{
                    Fecha: "01-01-2019", partidos: [
                        { E1: 'Club Italo', E2: 'Barinitas', local: 'Estadio la Carolina', Hora: '9:00am' }
                    ]
                }];
                teams.value = [{ nombre: 'Club Italo', ciudad: 'barinas', categoria: 'liga 1', jugadores: 25 }];
                locations.value = [{ name: 'Estadio la Carolina', URL: 'https://www.google.com/maps/embed?pb=...' }];
            } finally {
                isLoading.value = false;
            }
        };

        const clearAllMessages = async () => {
            if (!confirm('¿Borrar TODOS los mensajes?')) return;
            try {
                isLoading.value = true;
                await database.ref('chat').remove();
                chatMessages.value = {};
                errorMessage.value = 'Chat limpiado';
                setTimeout(() => errorMessage.value = '', 2000);
            } catch (err) {
                errorMessage.value = 'Error al limpiar';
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
                console.log('💬 Mensajes cargados:', Object.keys(processed).length);
                scrollToBottom();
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
                scrollToBottom(); // Scroll después de enviar
            } catch (e) { errorMessage.value = 'Error enviando'; }
        };

        const formatTime = (ts) => ts ? new Date(ts).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' }) : '';

        watch(currentView, (newView) => {
            if (newView === 'chat' && currentUser.value) {
                setupChatListener();
                setTimeout(() => scrollToBottom(), 200);
            }
        });

        onMounted(async () => {
            auth.onAuthStateChanged((user) => {
                currentUser.value = user;
                if (user && currentView.value === 'chat') {
                    setupChatListener();
                    setTimeout(() => scrollToBottom(), 200);
                }
            });
            await fetchData();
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