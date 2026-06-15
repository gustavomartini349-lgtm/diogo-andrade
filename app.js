import { supabase } from './supabaseClient.js';

// ESTADO GLOBAL DA APLICAÇÃO
let state = {
    currentUser: null,
    currentView: 'dashboard',
    users: [],
    clients: [],
    transactions: [],
    chartInstance: null
};

// COMPATIBILIDADE COM A FUNÇÃO ANTIGA
function saveStateToLocalStorage() {
    // Agora os dados são salvos em tempo real na nuvem do Supabase!
}

// FORMATADORES
const formatCurrency = (value) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
};

const formatDate = (dateStr) => {
    if (!dateStr) return 'Nunca';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

// CONTROLE DE MODAL
function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.add('show');
        
        // Se for o modal de transação, preencher a data com o dia de hoje por padrão
        if (modalId === 'modal-transaction') {
            const today = new Date().toISOString().split('T')[0];
            document.getElementById('trans-date').value = today;
        }
    }
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.remove('show');
        // Limpa o formulário associado
        const form = modal.querySelector('form');
        if (form) form.reset();
    }
}

// INICIALIZAÇÃO E AUTENTICAÇÃO
document.addEventListener('DOMContentLoaded', () => {
    initApp();
});

async function initApp() {
    // Verificar se há login salvo na sessão
    const savedUser = sessionStorage.getItem('bf_logged_user');
    if (savedUser) {
        state.currentUser = JSON.parse(savedUser);
        await showApp();
    } else {
        showLogin();
    }

    // Configurar listener de submit do Login
    document.getElementById('loginForm').addEventListener('submit', handleLogin);
    
    // Configurar listeners do Menu Lateral
    document.querySelectorAll('.sidebar-item-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const targetView = e.currentTarget.getAttribute('data-view');
            switchView(targetView);
        });
    });

    // Configurar listener do logout
    document.getElementById('btnLogout').addEventListener('click', logout);
    
    // Configurar filtros financeiros em tempo real
    document.getElementById('filter-type').addEventListener('change', renderTransactions);
    document.getElementById('filter-search').addEventListener('input', renderTransactions);
    document.getElementById('filter-month').addEventListener('change', renderTransactions);

    // Configurar filtro de clientes em tempo real
    document.getElementById('search-client').addEventListener('input', renderClients);
    
    // Definir mês atual como filtro padrão
    const now = new Date();
    const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    document.getElementById('filter-month').value = currentMonthStr;
}

// CARREGAR DADOS INICIAIS DO SUPABASE
async function loadInitialData() {
    try {
        // Carrega dados de clientes
        const { data: clients, error: errClients } = await supabase
            .from('bf_clients')
            .select('*');
        if (errClients) throw errClients;
        state.clients = clients || [];

        // Carrega dados de transações
        const { data: transactions, error: errTransactions } = await supabase
            .from('bf_transactions')
            .select('*');
        if (errTransactions) throw errTransactions;
        state.transactions = transactions || [];

        // Carrega dados de usuários (apenas se for admin)
        if (state.currentUser && state.currentUser.role === 'admin') {
            const { data: users, error: errUsers } = await supabase
                .from('bf_users')
                .select('*');
            if (errUsers) throw errUsers;
            state.users = users || [];
        }
    } catch (err) {
        console.error('Erro ao conectar ou ler dados do Supabase:', err);
    }
}

async function handleLogin(e) {
    e.preventDefault();
    const userVal = document.getElementById('username').value.trim().toLowerCase();
    const passVal = document.getElementById('password').value;
    const errorAlert = document.getElementById('loginError');

    try {
        // Buscar usuário compatível no Supabase usando maybeSingle para evitar lançar erro se não encontrar
        const { data: user, error } = await supabase
            .from('bf_users')
            .select('*')
            .eq('username', userVal)
            .maybeSingle();

        if (error) {
            console.error('Erro de conexão/tabela no Supabase:', error);
            if (error.code === '42P01') {
                alert('Erro: A tabela "bf_users" não existe no banco de dados. Você executou o script SQL no painel do Supabase?');
            } else {
                alert('Erro de conexão com a nuvem: ' + error.message);
            }
            return;
        }

        if (!user || user.password !== passVal) {
            errorAlert.style.display = 'block';
            document.getElementById('password').value = '';
            return;
        }

        errorAlert.style.display = 'none';
        state.currentUser = user;
        sessionStorage.setItem('bf_logged_user', JSON.stringify(user));
        await showApp();
    } catch (err) {
        console.error(err);
        alert('Erro inesperado ao processar login.');
    }
}

function logout() {
    sessionStorage.removeItem('bf_logged_user');
    state.currentUser = null;
    showLogin();
}

function showLogin() {
    document.getElementById('loginView').style.display = 'flex';
    document.getElementById('appView').style.display = 'none';
    document.getElementById('username').value = '';
    document.getElementById('password').value = '';
}

async function showApp() {
    document.getElementById('loginView').style.display = 'none';
    document.getElementById('appView').style.display = 'grid';
    
    // Renderiza avatar e info do usuário logado na sidebar
    const username = state.currentUser.username;
    const role = state.currentUser.role === 'admin' ? 'Administrador' : 'Barbeiro';
    document.getElementById('nav-user-name').innerText = username.charAt(0).toUpperCase() + username.slice(1);
    document.getElementById('nav-user-role').innerText = role;
    document.getElementById('nav-user-avatar').innerText = username.substring(0, 2).toUpperCase();

    // Controle de acesso no menu
    const menuUsers = document.getElementById('menu-item-users');
    if (state.currentUser.role === 'admin') {
        menuUsers.style.display = 'block';
    } else {
        menuUsers.style.display = 'none';
    }

    // Carrega todos os dados do banco de dados na nuvem
    await loadInitialData();

    // Ir para o dashboard inicialmente
    switchView('dashboard');
}

// ROTEAMENTO DE VISÕES (SPA)
function switchView(viewName) {
    state.currentView = viewName;

    // Atualizar classe ativa na barra lateral
    document.querySelectorAll('.sidebar-item-btn').forEach(btn => {
        if (btn.getAttribute('data-view') === viewName) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });

    // Ocultar todas as seções e mostrar apenas a ativa
    const sections = ['dashboard', 'transactions', 'clients', 'users'];
    sections.forEach(s => {
        const el = document.getElementById(`view-${s}`);
        if (s === viewName) {
            el.style.display = 'block';
        } else {
            el.style.display = 'none';
        }
    });

    // Customizar Header (Títulos e Ações) dependendo da Tela
    const pageTitle = document.getElementById('page-title');
    const pageSubtitle = document.getElementById('page-subtitle');
    const headerActions = document.getElementById('header-actions');

    headerActions.innerHTML = ''; // Limpar ações antigas

    if (viewName === 'dashboard') {
        pageTitle.innerText = 'Dashboard';
        pageSubtitle.innerText = 'Resumo geral das operações da barbearia.';
        
        // Ação rápida
        headerActions.innerHTML = `
            <button class="btn-action" onclick="openModal('modal-transaction')">
                <i class="fa-solid fa-plus"></i> Novo Lançamento
            </button>
        `;
        renderDashboard();
    } 
    else if (viewName === 'transactions') {
        pageTitle.innerText = 'Fluxo de Caixa';
        pageSubtitle.innerText = 'Controle detalhado de entradas, despesas e lucros.';
        
        headerActions.innerHTML = `
            <button class="btn-action" onclick="openModal('modal-transaction')">
                <i class="fa-solid fa-plus"></i> Nova Transação
            </button>
        `;
        renderTransactions();
    } 
    else if (viewName === 'clients') {
        pageTitle.innerText = 'Lista de Clientes';
        pageSubtitle.innerText = 'Cadastro e histórico de visitas dos seus clientes.';
        
        headerActions.innerHTML = `
            <button class="btn-action" onclick="openModal('modal-client')">
                <i class="fa-solid fa-user-plus"></i> Cadastrar Cliente
            </button>
        `;
        renderClients();
    } 
    else if (viewName === 'users') {
        pageTitle.innerText = 'Acessos ao Sistema';
        pageSubtitle.innerText = 'Crie logins e gerencie quem pode acessar e lançar dados.';
        
        headerActions.innerHTML = `
            <button class="btn-action" onclick="openModal('modal-user')">
                <i class="fa-solid fa-user-shield"></i> Adicionar Acesso
            </button>
        `;
        renderUsers();
    }
}

// RENDERS

// 1. DASHBOARD
function renderDashboard() {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth(); // 0-11

    // Saldo Total Histórico (Todas as transações de sempre)
    let saldoGeral = 0;
    state.transactions.forEach(t => {
        const val = parseFloat(t.value);
        if (t.type === 'in') {
            saldoGeral += val;
        } else {
            saldoGeral -= val;
        }
    });

    // Entradas e Despesas do Mês Atual
    let entradasMes = 0;
    let despesasMes = 0;

    state.transactions.forEach(t => {
        const transDate = new Date(t.date + 'T00:00:00'); // Trata timezone local de forma segura
        const val = parseFloat(t.value);
        if (transDate.getFullYear() === currentYear && transDate.getMonth() === currentMonth) {
            if (t.type === 'in') {
                entradasMes += val;
            } else {
                despesasMes += val;
            }
        }
    });

    // Atualizar os cards de estatísticas no DOM
    const balanceEl = document.getElementById('dash-balance');
    balanceEl.innerText = formatCurrency(saldoGeral);
    balanceEl.style.color = saldoGeral >= 0 ? 'var(--text-primary)' : 'var(--color-danger)';
    
    document.getElementById('dash-income').innerText = formatCurrency(entradasMes);
    document.getElementById('dash-expense').innerText = formatCurrency(despesasMes);

    // Transações Recentes (Últimas 5 realizadas)
    const recentContainer = document.getElementById('dash-recent-transactions');
    recentContainer.innerHTML = '';

    // Ordenar por data decrescente e ID decrescente para mais recente primeiro
    const sortedTrans = [...state.transactions].sort((a, b) => {
        const dateDiff = new Date(b.date + 'T00:00:00') - new Date(a.date + 'T00:00:00');
        return dateDiff !== 0 ? dateDiff : b.id - a.id;
    });

    const recent = sortedTrans.slice(0, 5);

    if (recent.length === 0) {
        recentContainer.innerHTML = `
            <div class="empty-state">
                <i class="fa-solid fa-receipt"></i>
                <p>Nenhuma transação lançada ainda.</p>
            </div>
        `;
    } else {
        recent.forEach(t => {
            const item = document.createElement('div');
            item.className = 'transaction-item fade-in';
            item.innerHTML = `
                <div class="trans-details">
                    <div class="trans-type-icon ${t.type}">
                        <i class="fa-solid ${t.type === 'in' ? 'fa-arrow-up' : 'fa-arrow-down'}"></i>
                    </div>
                    <div class="trans-info">
                        <span class="trans-desc">${t.description}</span>
                        <span class="trans-meta">${formatDate(t.date)}</span>
                    </div>
                </div>
                <span class="trans-value ${t.type}">
                    ${t.type === 'in' ? '+' : '-'} ${formatCurrency(parseFloat(t.value))}
                </span>
            `;
            recentContainer.appendChild(item);
        });
    }

    // Inicializar Gráficos (Chart.js)
    renderDashboardChart(entradasMes, despesasMes);
}

function renderDashboardChart(income, expense) {
    const ctx = document.getElementById('financialChart').getContext('2d');
    
    // Destruir gráfico existente para evitar leaks ou bugs de renderização
    if (state.chartInstance) {
        state.chartInstance.destroy();
    }

    if (income === 0 && expense === 0) {
        // Sem dados no mês atual, mostrar placeholder de gráfico vazio
        state.chartInstance = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: ['Sem movimentações'],
                datasets: [{
                    data: [1],
                    backgroundColor: ['#222225'],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        labels: { color: '#a0a0ab', font: { family: 'Inter' } }
                    },
                    tooltip: { enabled: false }
                }
            }
        });
        return;
    }

    state.chartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Entradas (Faturamento)', 'Despesas (Custos)'],
            datasets: [{
                data: [income, expense],
                backgroundColor: ['#d4af37', '#e74c3c'],
                borderColor: '#18181c',
                borderWidth: 3,
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        color: '#a0a0ab',
                        font: {
                            family: 'Inter',
                            size: 12
                        },
                        padding: 20
                    }
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            let label = context.label || '';
                            if (label) {
                                label += ': ';
                            }
                            if (context.raw !== null) {
                                label += formatCurrency(context.raw);
                            }
                            return label;
                        }
                    }
                }
            },
            cutout: '70%'
        }
    });
}

// 2. TRANSAÇÕES
function renderTransactions() {
    const typeFilter = document.getElementById('filter-type').value;
    const searchFilter = document.getElementById('filter-search').value.toLowerCase().trim();
    const monthFilter = document.getElementById('filter-month').value; // YYYY-MM

    const tbody = document.getElementById('transactions-table-body');
    tbody.innerHTML = '';

    // Filtrar a lista
    let filtered = state.transactions.filter(t => {
        // Filtro de Tipo
        if (typeFilter !== 'all' && t.type !== typeFilter) return false;
        
        // Filtro de Busca (Descrição)
        if (searchFilter && !t.description.toLowerCase().includes(searchFilter)) return false;

        // Filtro de Mês (Data no formato YYYY-MM-DD)
        if (monthFilter) {
            const transMonth = t.date.substring(0, 7); // Pega 'YYYY-MM'
            if (transMonth !== monthFilter) return false;
        }

        return true;
    });

    // Ordenar por data decrescente
    filtered.sort((a, b) => {
        const dateDiff = new Date(b.date + 'T00:00:00') - new Date(a.date + 'T00:00:00');
        return dateDiff !== 0 ? dateDiff : b.id - a.id;
    });

    if (filtered.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" style="text-align: center; color: var(--text-muted); padding: 40px 0;">
                    <i class="fa-solid fa-magnifying-glass" style="font-size: 1.8rem; margin-bottom: 10px; display: block; color: var(--border-color);"></i>
                    Nenhuma transação encontrada com os filtros selecionados.
                </td>
            </tr>
        `;
        return;
    }

    filtered.forEach(t => {
        const tr = document.createElement('tr');
        tr.className = 'fade-in';
        
        const badgeType = t.type === 'in' ? 'Entrada' : 'Despesa';
        const badgeClass = t.type === 'in' ? 'badge in' : 'badge out';
        const valSign = t.type === 'in' ? '+' : '-';
        const valClass = t.type === 'in' ? 'trans-value in' : 'trans-value out';

        tr.innerHTML = `
            <td>${formatDate(t.date)}</td>
            <td style="font-weight: 500;">${t.description}</td>
            <td><span class="${badgeClass}">${badgeType}</span></td>
            <td><span class="${valClass}">${valSign} ${formatCurrency(parseFloat(t.value))}</span></td>
            <td>
                <div class="table-actions">
                    <button class="btn-table-icon delete" onclick="deleteTransaction(${t.id})" title="Excluir Transação">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// 3. CLIENTES
function renderClients() {
    const searchFilter = document.getElementById('search-client').value.toLowerCase().trim();
    const tbody = document.getElementById('clients-table-body');
    tbody.innerHTML = '';

    // Filtrar clientes
    let filtered = state.clients.filter(c => {
        return c.name.toLowerCase().includes(searchFilter) || (c.phone && c.phone.includes(searchFilter));
    });

    // Ordenar alfabeticamente
    filtered.sort((a, b) => a.name.localeCompare(b.name));

    if (filtered.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" style="text-align: center; color: var(--text-muted); padding: 40px 0;">
                    <i class="fa-solid fa-users-slash" style="font-size: 1.8rem; margin-bottom: 10px; display: block; color: var(--border-color);"></i>
                    Nenhum cliente cadastrado ou correspondente à busca.
                </td>
            </tr>
        `;
        return;
    }

    filtered.forEach(c => {
        const tr = document.createElement('tr');
        tr.className = 'fade-in';
        
        tr.innerHTML = `
            <td style="font-weight: 600; color: var(--text-primary);">${c.name}</td>
            <td>${c.phone || '<span style="color: var(--text-muted)">Sem telefone</span>'}</td>
            <td>${c.email || '<span style="color: var(--text-muted)">Sem e-mail</span>'}</td>
            <td>${formatDate(c.lastVisit)}</td>
            <td>
                <div class="table-actions">
                    <button class="btn-table-icon" onclick="registerVisit(${c.id})" title="Registrar Nova Visita Hoje">
                        <i class="fa-regular fa-calendar-check"></i>
                    </button>
                    <button class="btn-table-icon delete" onclick="deleteClient(${c.id})" title="Excluir Cliente">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// 4. USUÁRIOS
function renderUsers() {
    // Apenas admins podem ver a listagem
    if (state.currentUser.role !== 'admin') {
        const tbody = document.getElementById('users-table-body');
        tbody.innerHTML = `
            <tr>
                <td colspan="3" style="text-align: center; color: var(--color-danger); padding: 40px 0;">
                    <i class="fa-solid fa-user-lock" style="font-size: 2rem; margin-bottom: 10px; display: block;"></i>
                    Erro: Você não tem permissão para visualizar estes dados.
                </td>
            </tr>
        `;
        return;
    }

    const tbody = document.getElementById('users-table-body');
    tbody.innerHTML = '';

    state.users.forEach(u => {
        const tr = document.createElement('tr');
        tr.className = 'fade-in';
        
        const badgeClass = u.role === 'admin' ? 'badge admin' : 'badge operator';
        const badgeText = u.role === 'admin' ? 'Administrador' : 'Barbeiro / Operador';
        
        // Impedir o admin de se auto-excluir para evitar bugs de lockout
        const isSelf = u.username.toLowerCase() === state.currentUser.username.toLowerCase();
        
        const deleteButton = isSelf 
            ? `<span style="color: var(--text-muted); font-size: 0.8rem; font-style: italic;">Você (Logado)</span>`
            : `<button class="btn-table-icon delete" onclick="deleteUser('${u.username}')" title="Remover Acesso">
                   <i class="fa-solid fa-trash-can"></i>
               </button>`;

        tr.innerHTML = `
            <td style="font-weight: 600;">${u.username}</td>
            <td><span class="${badgeClass}">${badgeText}</span></td>
            <td>
                <div class="table-actions">
                    ${deleteButton}
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// SALVAR LANÇAMENTOS (MUTAÇÕES NO SUPABASE)

// 1. TRANSAÇÃO
async function saveTransaction() {
    const type = document.getElementById('trans-type').value;
    const description = document.getElementById('trans-desc').value.trim();
    const value = parseFloat(document.getElementById('trans-value').value);
    const date = document.getElementById('trans-date').value;

    if (!description || isNaN(value) || value <= 0 || !date) {
        alert('Por favor, preencha todos os campos corretamente.');
        return;
    }

    try {
        const newTransaction = {
            type,
            description,
            value,
            date
        };

        const { data, error } = await supabase
            .from('bf_transactions')
            .insert([newTransaction])
            .select();

        if (error) throw error;

        // Atualiza estado local
        if (data && data[0]) {
            state.transactions.push(data[0]);
        } else {
            await loadInitialData();
        }
        
        closeModal('modal-transaction');
        
        // Tentar registrar visita automaticamente se o nome de um cliente estiver na descrição
        await checkAndLinkClientVisit(description, date);

        // Recarregar a view atual
        switchView(state.currentView);
    } catch (err) {
        console.error(err);
        alert('Erro ao salvar transação no banco de dados na nuvem.');
    }
}

async function deleteTransaction(id) {
    if (confirm('Tem certeza que deseja excluir esta transação? Esta ação não pode ser desfeita.')) {
        try {
            const { error } = await supabase
                .from('bf_transactions')
                .delete()
                .eq('id', id);

            if (error) throw error;

            state.transactions = state.transactions.filter(t => t.id !== id);
            switchView(state.currentView);
        } catch (err) {
            console.error(err);
            alert('Erro ao excluir transação no banco de dados na nuvem.');
        }
    }
}

// 2. CLIENTES
async function saveClient() {
    const name = document.getElementById('client-name').value.trim();
    const phone = document.getElementById('client-phone').value.trim();
    const email = document.getElementById('client-email').value.trim();

    if (!name) {
        alert('Por favor, insira o nome do cliente.');
        return;
    }

    try {
        const newClient = {
            name,
            phone: phone || '',
            email: email || '',
            lastVisit: '' // Sem visitas ao cadastrar
        };

        const { data, error } = await supabase
            .from('bf_clients')
            .insert([newClient])
            .select();

        if (error) throw error;

        if (data && data[0]) {
            state.clients.push(data[0]);
        } else {
            await loadInitialData();
        }
        
        closeModal('modal-client');
        switchView(state.currentView);
    } catch (err) {
        console.error(err);
        alert('Erro ao cadastrar cliente no banco de dados na nuvem.');
    }
}

async function deleteClient(id) {
    if (confirm('Deseja realmente excluir este cliente? Histórico de visitas local será limpo.')) {
        try {
            const { error } = await supabase
                .from('bf_clients')
                .delete()
                .eq('id', id);

            if (error) throw error;

            state.clients = state.clients.filter(c => c.id !== id);
            switchView(state.currentView);
        } catch (err) {
            console.error(err);
            alert('Erro ao excluir cliente do banco de dados na nuvem.');
        }
    }
}

async function registerVisit(clientId) {
    const client = state.clients.find(c => c.id === clientId);
    if (client) {
        const today = new Date().toISOString().split('T')[0];
        try {
            const { error } = await supabase
                .from('bf_clients')
                .update({ lastVisit: today })
                .eq('id', clientId);

            if (error) throw error;

            client.lastVisit = today;
            renderClients();
            alert(`Visita de ${client.name} registrada com sucesso hoje (${formatDate(today)})!`);
        } catch (err) {
            console.error(err);
            alert('Erro ao registrar visita no banco de dados na nuvem.');
        }
    }
}

// Helper para vincular transações à última visita de um cliente de forma inteligente
async function checkAndLinkClientVisit(description, date) {
    const lowerDesc = description.toLowerCase();
    
    // Tenta encontrar algum cliente cujo nome esteja contido na descrição da transação
    const foundClient = state.clients.find(c => lowerDesc.includes(c.name.toLowerCase()));
    
    if (foundClient) {
        // Se a transação for mais recente ou não tiver data de última visita anterior
        if (!foundClient.lastVisit || new Date(date + 'T00:00:00') > new Date(foundClient.lastVisit + 'T00:00:00')) {
            try {
                const { error } = await supabase
                    .from('bf_clients')
                    .update({ lastVisit: date })
                    .eq('id', foundClient.id);

                if (error) throw error;
                foundClient.lastVisit = date;
            } catch (err) {
                console.error('Erro ao atualizar visita do cliente vinculada automaticamente:', err);
            }
        }
    }
}

// 3. USUÁRIOS
async function saveUser() {
    const usernameInput = document.getElementById('user-username').value.trim().toLowerCase();
    const passwordInput = document.getElementById('user-password').value;
    const roleInput = document.getElementById('user-role').value;

    if (!usernameInput || !passwordInput) {
        alert('Por favor, insira usuário e senha.');
        return;
    }

    // Verificar duplicado local
    const isDuplicate = state.users.some(u => u.username.toLowerCase() === usernameInput);
    if (isDuplicate) {
        alert('Este nome de usuário já está cadastrado.');
        return;
    }

    try {
        const newUser = {
            username: usernameInput,
            password: passwordInput,
            role: roleInput
        };

        const { error } = await supabase
            .from('bf_users')
            .insert([newUser]);

        if (error) throw error;

        state.users.push(newUser);
        closeModal('modal-user');
        switchView(state.currentView);
    } catch (err) {
        console.error(err);
        alert('Erro ao criar novo acesso no banco de dados na nuvem.');
    }
}

async function deleteUser(username) {
    if (confirm(`Remover permanentemente o acesso do usuário "${username}"?`)) {
        try {
            const { error } = await supabase
                .from('bf_users')
                .delete()
                .eq('username', username.toLowerCase());

            if (error) throw error;

            state.users = state.users.filter(u => u.username.toLowerCase() !== username.toLowerCase());
            switchView(state.currentView);
        } catch (err) {
            console.error(err);
            alert('Erro ao remover acesso do banco de dados na nuvem.');
        }
    }
}

// EXPORTAR BACKUP DOS DADOS (JSON)
function exportBackup() {
    const backupData = {
        users: state.users,
        clients: state.clients,
        transactions: state.transactions,
        exportedAt: new Date().toISOString()
    };

    const jsonString = JSON.stringify(backupData, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const now = new Date();
    const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    
    const link = document.createElement('a');
    link.href = url;
    link.download = `backup_barbearia_diogo_andrade_${dateStr}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

// ATIVAR INPUT DE ARQUIVO PARA IMPORTAÇÃO
function triggerImport() {
    document.getElementById('import-file-input').click();
}

// IMPORTAR BACKUP DE DADOS PARA A NUVEM
function importBackup(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async function(e) {
        try {
            const data = JSON.parse(e.target.result);
            
            // Validação simples da estrutura
            if (!data.users || !data.clients || !data.transactions) {
                alert('Erro: Arquivo de backup inválido. Ele deve conter usuários, clientes e transações.');
                return;
            }

            if (confirm('Atenção: A restauração irá sobrescrever TODOS os dados do banco de dados na nuvem. Deseja prosseguir?')) {
                // 1. Limpar tabelas no Supabase
                const { error: errTx } = await supabase.from('bf_transactions').delete().neq('id', 0);
                const { error: errCl } = await supabase.from('bf_clients').delete().neq('id', 0);
                const { error: errUs } = await supabase.from('bf_users').delete().neq('username', '');

                if (errTx || errCl || errUs) {
                    console.error('Erros ao limpar banco de dados para restauração:', { errTx, errCl, errUs });
                }

                // 2. Inserir os dados do backup
                // Remover 'id' gerado ou injetar com IDENTITY GENERATED BY DEFAULT
                const { error: errInsUs } = await supabase.from('bf_users').insert(data.users);
                const { error: errInsCl } = await supabase.from('bf_clients').insert(data.clients);
                const { error: errInsTx } = await supabase.from('bf_transactions').insert(data.transactions);

                if (errInsUs || errInsCl || errInsTx) {
                    console.error('Erros ao reinserir dados de backup:', { errInsUs, errInsCl, errInsTx });
                    alert('Houve um erro parcial ao importar os dados para o Supabase. Verifique o console.');
                } else {
                    alert('Dados importados e salvos com sucesso no Supabase!');
                }
                location.reload();
            }
        } catch (err) {
            alert('Erro ao processar o arquivo de backup. Certifique-se de que é um arquivo .json válido.');
            console.error(err);
        }
    };
    reader.readAsText(file);
}

// COMPATIBILIDADE COM ES MODULES (VINCULAR FUNÇÕES AO WINDOW GLOBAL)
window.openModal = openModal;
window.closeModal = closeModal;
window.saveTransaction = saveTransaction;
window.deleteTransaction = deleteTransaction;
window.saveClient = saveClient;
window.deleteClient = deleteClient;
window.registerVisit = registerVisit;
window.saveUser = saveUser;
window.deleteUser = deleteUser;
window.exportBackup = exportBackup;
window.triggerImport = triggerImport;
window.importBackup = importBackup;
