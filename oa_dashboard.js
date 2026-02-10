// Organization Admin Dashboard Logic (Supabase Refactor)

let currentOA = null;

async function initOADashboard() {
    if (!await checkAuth()) return;

    currentOA = getCurrentUser();
    if (currentOA.role !== 'org_admin') {
        window.location.href = 'index.html';
        return;
    }

    document.getElementById('orgNameDisplay').textContent = currentOA.organization_name;

    showSection('overview');
}

function showSection(section) {
    document.querySelectorAll('.content-section').forEach(s => s.classList.add('hidden'));
    document.querySelectorAll('.nav-link').forEach(link => link.classList.remove('active'));

    document.getElementById(section + 'Section').classList.remove('hidden');
    document.querySelector(`[onclick="showSection('${section}')"]`).classList.add('active');

    if (section === 'departments') {
        loadDepartments();
    } else if (section === 'overview') {
        loadStats();
    }
}

/**
 * Load Dashboard Stats
 */
async function loadStats() {
    const sb = getSupabase();

    // Stats: Total Depts
    const { count: deptCount, error: deptError } = await sb
        .from('departments')
        .select('*', { count: 'exact', head: true })
        .eq('organization_name', currentOA.organization_name);

    // Stats: Verified HODs (count depts where is_verified is true)
    const { count: hodCount, error: hodError } = await sb
        .from('departments')
        .select('*', { count: 'exact', head: true })
        .eq('organization_name', currentOA.organization_name)
        .eq('is_verified', true);

    // Stats: Pending HODs
    const { count: pendingCount, error: pendingError } = await sb
        .from('departments')
        .select('*', { count: 'exact', head: true })
        .eq('organization_name', currentOA.organization_name)
        .eq('is_verified', false);

    if (!deptError) {
        document.getElementById('statsTotalDepts').textContent = deptCount || 0;
    }
    if (!hodError) {
        document.getElementById('statsVerifiedHods').textContent = hodCount || 0;
    }
    if (!pendingError) {
        document.getElementById('statsPendingHods').textContent = pendingCount || 0;
    }
}

/**
 * Load Departments
 */
async function loadDepartments() {
    const sb = getSupabase();
    const tbody = document.getElementById('departmentsTableBody');
    tbody.innerHTML = '<tr><td colspan="4" class="text-center">Loading...</td></tr>';

    const { data: depts, error } = await sb
        .from('departments')
        .select('*')
        .eq('organization_name', currentOA.organization_name); // Assuming name is unique identifier for scope in this simple schema

    if (error) {
        tbody.innerHTML = '<tr><td colspan="4" class="text-center text-danger">Error loading data</td></tr>';
        return;
    }

    if (depts.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="text-center">No Departments Created</td></tr>`;
        return;
    }

    tbody.innerHTML = depts.map(d => `
        <tr>
            <td><strong>${d.name || d.department_name}</strong></td> <!-- Handling both potential col names -->
            <td>
                ${d.is_verified
            ? '<span style="text-decoration: line-through; opacity: 0.5;">' + d.access_code + '</span>'
            : '<code>' + d.access_code + '</code>'
        }
            </td>
            <td>
                 <span class="badge ${d.is_verified ? 'badge-success' : 'badge-warning'}">
                    ${d.is_verified ? 'Verified' : 'Pending HOD'}
                </span>
            </td>
            <td>${formatDate(d.created_at)}</td>
        </tr>
    `).join('');
}

/**
 * Create Department with HOD Account
 */
async function createDepartment(event) {
    event.preventDefault();

    const deptName = document.getElementById('deptName').value.trim();
    const hodEmail = document.getElementById('hodEmail').value.trim();

    if (!deptName || !hodEmail) {
        showNotification('Please fill all fields', 'error');
        return;
    }

    // 1. Check if HOD email already exists
    const existing = await getProfileByEmail(hodEmail);
    if (existing) {
        showNotification('HOD email already registered', 'error');
        return;
    }

    // 2. Generate DAC and temporary password
    const dac = generateDAC();
    const tempPassword = generatePassword('HOD');


    // 3. Create HOD in Supabase Auth (Sync)
    const { success: authSuccess, data: authData, error: authError } = await createAuthUser(hodEmail, tempPassword);

    if (!authSuccess) {
        showNotification('Error creating HOD Auth User: ' + authError, 'error');
        return;
    }

    const hodAuthId = authData.user ? authData.user.id : null; // Get the UUID from Auth

    // 4. Create department record (Store credentials)
    const sb = getSupabase();
    const { data, error } = await sb
        .from('departments')
        .insert([{
            department_name: deptName,
            organization_name: currentOA.organization_name,
            access_code: dac,
            is_verified: false,
            hod_id: hodAuthId, // Link to Auth User ID
            hod_email: hodEmail,
            hod_password: tempPassword
        }])
        .select();

    if (error) {
        console.error(error);
        showNotification('Error creating department: ' + error.message, 'error');
        // Note: We might want to rollback the Auth user creation here ideally, but for now we just show error.
        return;
    }

    // 5. Display credentials
    const dacDisplay = document.getElementById('generatedDAC');
    dacDisplay.innerHTML = `
        <div style="background: var(--success); color: white; padding: 1rem; margin-top: 1rem; border-radius: 4px; position: relative;">
            <button onclick="copyDepartmentCredentials('${deptName}', '${dac}', '${hodEmail}', '${tempPassword}')" 
                    style="position: absolute; top: 10px; right: 10px; background: rgba(255,255,255,0.2); border: none; color: white; padding: 8px 12px; border-radius: 4px; cursor: pointer; font-size: 14px; transition: background 0.2s;"
                    onmouseover="this.style.background='rgba(255,255,255,0.3)'"
                    onmouseout="this.style.background='rgba(255,255,255,0.2)'"
                    title="Copy credentials to clipboard">
                📋 Copy
            </button>
            <h4>Department & HOD Account Created!</h4>
            <p><strong>Department:</strong> ${deptName}</p>
            <p><strong>DAC:</strong> <code style="background: rgba(255,255,255,0.2); padding: 0.25rem 0.5rem; border-radius: 4px;">${dac}</code></p>
            <p><strong>HOD Email:</strong> ${hodEmail}</p>
            <p><strong>Temporary Password:</strong> <strong>${tempPassword}</strong></p>
            <p style="margin-top: 0.5rem; font-size: 0.9rem;">⚠️ Share these credentials with the HOD. They must change password on first login.</p>
        </div>
    `;

    showNotification('Department & HOD Account Created Successfully!', 'success');
    document.getElementById('deptName').value = '';
    document.getElementById('hodEmail').value = '';
    loadDepartments();
}

/**
 * Copy Department/HOD credentials to clipboard
 */
function copyDepartmentCredentials(deptName, dac, hodEmail, tempPassword) {
    const credentialsText = `Department & HOD Credentials:\nDepartment: ${deptName}\nDAC: ${dac}\nHOD Email: ${hodEmail}\nTemporary Password: ${tempPassword}\n\nNote: HOD must change password on first login.`;

    // Use the Clipboard API
    navigator.clipboard.writeText(credentialsText).then(() => {
        showNotification('Credentials copied to clipboard!', 'success');
    }).catch(err => {
        // Fallback for older browsers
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

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initOADashboard);
} else {
    initOADashboard();
}
