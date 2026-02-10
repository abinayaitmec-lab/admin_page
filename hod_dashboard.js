// HOD Dashboard Logic (Supabase Refactor)

let currentHOD = null;

async function initHODDashboard() {
    if (!await checkAuth()) return;

    currentHOD = getCurrentUser();
    if (currentHOD.role !== 'hod') {
        window.location.href = 'index.html';
        return;
    }

    // Set Dashboard Info
    document.getElementById('deptNameDisplay').textContent = currentHOD.department_name;
    document.getElementById('hodNameDisplay').textContent = currentHOD.email;
    document.getElementById('orgNameCard').textContent = currentHOD.organization_name;

    updateDashboardStats();
    showSection('overview');
}

function showSection(section) {
    document.querySelectorAll('.content-section').forEach(s => s.classList.add('hidden'));
    document.querySelectorAll('.nav-link').forEach(link => link.classList.remove('active'));

    const sectionEl = document.getElementById(section + 'Section');
    if (sectionEl) sectionEl.classList.remove('hidden');

    const linkEl = document.querySelector(`[onclick="showSection('${section}')"]`);
    if (linkEl) linkEl.classList.add('active');

    if (section === 'guides-list') {
        loadProjectGuides();
    } else if (section === 'overview') {
        updateDashboardStats();
    }
}

/**
 * Update Stats
 */
async function updateDashboardStats() {
    const sb = getSupabase();

    // Need Org ID for faculty table queries
    const { data: org } = await sb
        .from('organization')
        .select('organization_id')
        .eq('name', currentHOD.organization_name)
        .maybeSingle();

    if (!org) return;

    // Count PGs in Faculty Table
    const { count, error } = await sb
        .from('faculty')
        .select('*', { count: 'exact', head: true })
        .eq('organization_id', org.organization_id)
        .eq('department_name', currentHOD.department_name);

    if (!error) {
        document.getElementById('totalGuidesCount').textContent = count;
    }
}

/**
 * Create Project Guide in Faculty Table
 */
async function createProjectGuide(event) {
    event.preventDefault();

    const email = document.getElementById('pgEmail').value.trim();
    if (!email) return;

    // Check if user exists (in profiles or faculty)
    const existing = await getProfileByEmail(email);
    if (existing) {
        showNotification('User already exists', 'error');
        return;
    }


    const password = generatePassword('PG');

    // 1. Create PG in Supabase Auth (Sync)
    const { success: authSuccess, data: authData, error: authError } = await createAuthUser(email, password);

    if (!authSuccess) {
        showNotification('Error creating PG Auth User: ' + authError, 'error');
        return;
    }

    const authUid = authData.user ? authData.user.id : crypto.randomUUID(); // Use Auth ID if available

    // Get Org ID
    const sb = getSupabase();
    const { data: org, error: orgError } = await sb
        .from('organization')
        .select('organization_id')
        .eq('name', currentHOD.organization_name)
        .single();

    if (orgError || !org) {
        showNotification('Error finding organization', 'error');
        return;
    }

    // Insert into Faculty Table
    const newFaculty = {
        auth_uid: authUid,
        email: email,
        name: email.split('@')[0],
        organization_id: org.organization_id,
        password: password,
        department_name: currentHOD.department_name,
        status: 'active'
    };

    const { error } = await sb
        .from('faculty')
        .insert([newFaculty]);

    if (error) {
        showNotification('Error creating Project Guide: ' + error.message, 'error');
        // Optional: rollback auth user
        return;
    }

    // Success UI
    const display = document.getElementById('newPGCredentials');
    display.innerHTML = `
        <div style="background: var(--success); color: white; padding: 1rem; margin-top: 1rem; border-radius: 4px; position: relative;">
            <button onclick="copyPGCredentials('${email}', '${password}')" 
                    style="position: absolute; top: 10px; right: 10px; background: rgba(255,255,255,0.2); border: none; color: white; padding: 8px 12px; border-radius: 4px; cursor: pointer; font-size: 14px; transition: background 0.2s;"
                    onmouseover="this.style.background='rgba(255,255,255,0.3)'"
                    onmouseout="this.style.background='rgba(255,255,255,0.2)'"
                    title="Copy credentials to clipboard">
                📋 Copy
            </button>
            <h4>Project Guide Created!</h4>
            <p><strong>Email:</strong> ${email}</p>
            <p><strong>Password:</strong> <strong>${password}</strong></p>
        </div>
    `;

    showNotification('Project Guide Added to Faculty Table', 'success');
    document.getElementById('pgName').value = '';
    document.getElementById('pgEmail').value = '';
    updateDashboardStats();
    loadProjectGuides();
}

/**
 * Copy Project Guide credentials to clipboard
 */
function copyPGCredentials(email, password) {
    const credentialsText = `Project Guide Credentials:\nEmail: ${email}\nPassword: ${password}`;

    // Use the Clipboard API
    navigator.clipboard.writeText(credentialsText).then(() => {
        showNotification('Credentials copied to clipboard!', 'success');
    }).catch(err => {
        // Fallback
        const textArea = document.createElement('textarea');
        textArea.value = credentialsText;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        document.body.appendChild(textArea);
        textArea.select();
        try {
            document.execCommand('copy');
            showNotification('Credentials copied to clipboard!', 'success');
        } catch (err) {
            showNotification('Failed to copy credentials', 'error');
        }
        document.body.removeChild(textArea);
    });
}

/**
 * Load PGs from Faculty Table
 */
async function loadProjectGuides() {
    const sb = getSupabase();
    const tbody = document.getElementById('pgTableBody');
    tbody.innerHTML = '<tr><td colspan="4" class="text-center">Loading...</td></tr>';

    // Get Org ID
    const { data: org } = await sb
        .from('organization')
        .select('organization_id')
        .eq('name', currentHOD.organization_name)
        .maybeSingle();

    if (!org) {
        tbody.innerHTML = '<tr><td colspan="4" class="text-center text-danger">Organization not found</td></tr>';
        return;
    }

    // Fetch Faculty
    const { data: pgs, error } = await sb
        .from('faculty')
        .select('*')
        .eq('organization_id', org.organization_id)
        .eq('department_name', currentHOD.department_name);

    if (error) {
        tbody.innerHTML = '<tr><td colspan="4" class="text-center text-danger">Error loading guides</td></tr>';
        return;
    }

    if (pgs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="text-center">No Project Guides found</td></tr>`;
        return;
    }

    tbody.innerHTML = pgs.map(pg => `
        <tr>
            <td>${pg.name || pg.email}</td> 
            <td>${pg.email}</td>
            <td>
                <span class="badge ${pg.status === 'active' ? 'badge-success' : 'badge-danger'}">
                    ${pg.status || 'active'}
                </span>
            </td>
            <td>
                <button class="btn btn-sm ${pg.status === 'active' ? 'btn-danger' : 'btn-success'}" onclick="toggleStatus('${pg.faculty_id}', '${pg.status || 'active'}')">
                    ${pg.status === 'active' ? 'Deactivate' : 'Activate'}
                </button>
            </td>
        </tr>
    `).join('');
}

/**
 * Toggle Status in Faculty Table
 */
async function toggleStatus(id, currentStatus) {
    const sb = getSupabase();
    const newStatus = currentStatus === 'active' ? 'inactive' : 'active';

    const { error } = await sb
        .from('faculty')
        .update({ status: newStatus })
        .eq('faculty_id', id);

    if (error) {
        showNotification('Error updating status', 'error');
    } else {
        showNotification('Status updated', 'success');
    }
}


if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initHODDashboard);
} else {
    initHODDashboard();
}
