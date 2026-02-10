// Super Admin Dashboard Logic (Supabase Refactor)

/**
 * Initialize dashboard on page load
 */
async function initDashboard() {
  // Check authentication
  if (!await checkAuth()) return;

  // Check if SA
  const currentUser = getCurrentUser();
  if (!currentUser || currentUser.role !== 'super_admin') {
    // Should have been caught by login, but double check
    return;
  }

  document.getElementById('userName').textContent = currentUser.name || 'Super Admin';

  // Load default
  showSection('organizations');
}

/**
 * Navigate between sections
 */
function showSection(section) {
  document.querySelectorAll('.content-section').forEach(s => s.classList.add('hidden'));
  document.querySelectorAll('.nav-link').forEach(link => link.classList.remove('active'));

  const selectedSection = document.getElementById(section + 'Section');
  if (selectedSection) selectedSection.classList.remove('hidden');

  const activeLink = document.querySelector(`[onclick="showSection('${section}')"]`);
  if (activeLink) activeLink.classList.add('active');

  if (section === 'organizations') {
    loadOrganizations();
  } else if (section === 'oa-list') {
    loadOAList();
  } else if (section === 'create-oa') {
    loadOrganizationsDropdown();
  }
}

/**
 * Load Organizations (From organization table)
 */
async function loadOrganizations() {
  const sb = getSupabase();
  const tbody = document.getElementById('organizationsTableBody');
  tbody.innerHTML = '<tr><td colspan="3" class="text-center">Loading...</td></tr>';

  // Fetch from organization table
  const { data: orgs, error } = await sb
    .from('organization')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error(error);
    tbody.innerHTML = '<tr><td colspan="3" class="text-center text-danger">Error loading data</td></tr>';
    return;
  }

  if (orgs.length === 0) {
    tbody.innerHTML = `
            <tr>
                <td colspan="3" class="text-center">
                    <div class="empty-state">
                        <div class="icon">📋</div>
                        <h3>No Organizations</h3>
                        <p>Create an Organization to get started</p>
                    </div>
                </td>
            </tr>
        `;
    return;
  }

  tbody.innerHTML = orgs.map(org => `
        <tr>
            <td><strong>${org.name}</strong></td>
            <td><code>${org.organization_key}</code></td>
            <td>${formatDate(org.created_at)}</td>
        </tr>
    `).join('');
}

/**
 * Load OA List (From org_admin table)
 */
async function loadOAList() {
  const sb = getSupabase();
  const tbody = document.getElementById('oaTableBody');
  tbody.innerHTML = '<tr><td colspan="4" class="text-center">Loading...</td></tr>';

  const { data: oas, error } = await sb
    .from('org_admin')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    tbody.innerHTML = '<tr><td colspan="4" class="text-center text-danger">Error loading OAs</td></tr>';
    return;
  }

  if (oas.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="text-center">No Organization Admins found</td></tr>`;
    return;
  }

  tbody.innerHTML = oas.map(oa => `
        <tr>
            <td>${oa.email}</td>
            <td>${oa.organization_name || '-'}</td>
            <td>
                <span class="badge ${(!oa.status || oa.status === 'active') ? 'badge-success' : 'badge-danger'}">
                    ${oa.status || 'Active'}
                </span>
            </td>
            <td>
               <!-- Actions if needed -->
            </td>
        </tr>
    `).join('');
}

/**
 * Create OA (And Organization)
 */
async function createOA(event) {
  event.preventDefault();

  const email = document.getElementById('oaEmail').value.trim();
  const selectedOrgKey = document.getElementById('oaOrganization').value.trim(); // This is organization_key

  if (!email || !selectedOrgKey) {
    showNotification('Please fill all fields', 'error');
    return;
  }

  const sb = getSupabase();

  // Fetch organization details using organization_key
  const { data: organization, error: orgError } = await sb
    .from('organization')
    .select('organization_id, organization_key, name')
    .eq('organization_key', selectedOrgKey)
    .single();

  if (orgError || !organization) {
    showNotification('Error fetching organization details', 'error');
    console.error('Organization fetch error:', orgError);
    return;
  }

  // Check if email exists
  const existing = await getProfileByEmail(email);
  if (existing) {
    showNotification('User already exists', 'error');
    return;
  }

  const password = generatePassword('OA');

  // Insert into org_admin table
  const newOA = {
    organization_id: organization.organization_id,
    organization_name: organization.name,
    email: email,
    password: password,
    role: 'ORG_ADMIN', // Schema says 'ORG_ADMIN'::text
    created_by: null // explicit null to avoid FK error with hardcoded SA
  };

  const { data, error } = await sb
    .from('org_admin')
    .insert([newOA])
    .select();


  if (error) {
    showNotification('Error creating OA: ' + error.message, 'error');
    return;
  }

  // Create Auth User (Sync credentials to Supabase Auth)
  const authResult = await createAuthUser(email, password);
  if (!authResult.success) {
    console.warn('OA created in DB but Auth user creation failed:', authResult.error);
    showNotification('OA created, but Auth sync failed: ' + authResult.error, 'warning');
  }

  // Display Credentials with Organization ID
  const passwordDisplay = document.getElementById('generatedPassword');

  passwordDisplay.innerHTML = `
        <div style="background: var(--success); color: white; padding: 1rem; margin-top: 1rem; border-radius: 4px; position: relative;">
            <button onclick="copyCredentials('${email}', '${organization.name}', '${organization.organization_key}', '${password}')" 
                    style="position: absolute; top: 10px; right: 10px; background: rgba(255,255,255,0.2); border: none; color: white; padding: 8px 12px; border-radius: 4px; cursor: pointer; font-size: 14px; transition: background 0.2s;"
                    onmouseover="this.style.background='rgba(255,255,255,0.3)'"
                    onmouseout="this.style.background='rgba(255,255,255,0.2)'"
                    title="Copy credentials to clipboard">
                📋 Copy
            </button>
            <h4>✅ OA Created!</h4>
            <p><strong>Email:</strong> ${email}</p>
            <p><strong>Organization:</strong> ${organization.name}</p>
            <p><strong>Organization ID:</strong> <code style="background: rgba(255,255,255,0.2); padding: 0.25rem 0.5rem; border-radius: 4px;">${organization.organization_key}</code></p>
            <p><strong>Password:</strong> <strong>${password}</strong></p>
            <small>Stored in org_admin table</small>
        </div>
    `;

  showNotification('Organization Admin Created!', 'success');
  document.getElementById('oaEmail').value = '';
  document.getElementById('oaOrganization').value = '';

  // Refresh lists
  loadOAList();
}

/**
 * Copy OA credentials to clipboard
 */
function copyCredentials(email, organization, organizationId, password) {
  const credentialsText = `OA Credentials:\nEmail: ${email}\nOrganization: ${organization}\nOrganization ID: ${organizationId}\nPassword: ${password}`;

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

/**
 * Create Organization (Creates an organization entry that can be selected when creating OAs)
 */
async function createOrganization(event) {
  event.preventDefault();

  const orgName = document.getElementById('orgName').value.trim();

  if (!orgName) {
    showNotification('Please enter organization name', 'error');
    return;
  }

  const sb = getSupabase();

  // Check if organization already exists in organization table
  const { data: existing, error: checkError } = await sb
    .from('organization')
    .select('name')
    .eq('name', orgName)
    .maybeSingle();

  if (existing) {
    showNotification('Organization already exists', 'error');
    return;
  }

  // Generate unique Organization ID
  const organizationKey = generateOID();

  // Insert into organization table
  const { data: newOrg, error: insertError } = await sb
    .from('organization')
    .insert({
      name: orgName,
      organization_key: organizationKey
    })
    .select()
    .single();

  if (insertError) {
    console.error('Error creating organization:', insertError);
    showNotification('Error creating organization: ' + insertError.message, 'error');
    return;
  }

  // Display success message with Organization ID
  showNotification('Organization created successfully!', 'success');

  // Show the generated Organization ID
  const successMessage = document.createElement('div');
  successMessage.style.cssText = 'margin-top: 1rem; padding: 1rem; background: var(--success); color: white; border-radius: var(--radius-md);';
  successMessage.innerHTML = `
    <h4 style="margin-bottom: 0.5rem;">✅ Organization Created!</h4>
    <p style="margin: 0.25rem 0;"><strong>Organization Name:</strong> ${orgName}</p>
    <p style="margin: 0.25rem 0;"><strong>Organization ID:</strong> <code style="background: rgba(255,255,255,0.2); padding: 0.25rem 0.5rem; border-radius: 4px;">${organizationKey}</code></p>
  `;

  // Insert after the form
  const form = event.target;
  const existingMessage = form.nextElementSibling;
  if (existingMessage && existingMessage.style.background) {
    existingMessage.remove();
  }
  form.insertAdjacentElement('afterend', successMessage);

  document.getElementById('orgName').value = '';

  // Refresh organizations list
  loadOrganizations();
}

/**
 * Load Organizations into Dropdown
 */
async function loadOrganizationsDropdown() {
  const sb = getSupabase();
  const dropdown = document.getElementById('oaOrganization');

  if (!dropdown) return;

  // Reset dropdown
  dropdown.innerHTML = '<option value="">-- Select Organization --</option>';

  // Fetch all organizations from organization table
  const { data: organizations, error } = await sb
    .from('organization')
    .select('organization_id, organization_key, name')
    .order('name');

  if (error) {
    console.error('Error loading organizations:', error);
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'Error loading organizations';
    option.disabled = true;
    dropdown.appendChild(option);
    return;
  }

  if (!organizations || organizations.length === 0) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'No organizations available - Create one first';
    option.disabled = true;
    dropdown.appendChild(option);
    return;
  }

  // Populate dropdown - use organization_key as value, show name
  organizations.forEach(org => {
    const option = document.createElement('option');
    option.value = org.organization_key; // Store the OID as value
    option.textContent = org.name; // Display the organization name
    option.dataset.orgId = org.organization_id; // Store UUID for reference
    dropdown.appendChild(option);
  });
}

// Bootstrap
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initDashboard);
} else {
  initDashboard();
}
