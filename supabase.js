
// Initialize Supabase Client
// Note: Using the CDN version in HTML, so 'supabase' object will be available globally
// <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>

const SUPABASE_URL = 'https://jaqwhsgxdixpiwkpvoqf.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImphcXdoc2d4ZGl4cGl3a3B2b3FmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjkxNTE1OTEsImV4cCI6MjA4NDcyNzU5MX0.-ZOfLmg_pvdPceNWKeaG4QuoSozrpkxKtmODDZTZi_4';

let supabaseClient = null;

function getSupabase() {
    if (!supabaseClient) {
        if (typeof supabase === 'undefined') {
            console.error('Supabase SDK not loaded! Make sure to include the CDN link.');
            return null;
        }
        supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    }
    return supabaseClient;
}

// --- Data Access Helpers ---

/**
 * Get profile by Email
 */
/**
 * Get profile by Email
 */
async function getProfileByEmail(email) {
    const sb = getSupabase();
    if (!sb) return null;

    // 1. Check Profiles Table (Legacy / HODs)
    try {
        const { data: profile, error } = await sb
            .from('profiles')
            .select('*')
            .eq('email', email)
            .maybeSingle();

        if (profile) return profile;
    } catch (e) {
        // Table might be missing during migration
        console.warn('Profiles table check skipped:', e);
    }

    // 2. Check Faculty Table (for Project Guides)
    const { data: faculty, error: facultyError } = await sb
        .from('faculty')
        .select('*, organization(name)') // Join to get org name
        .eq('email', email)
        .maybeSingle();

    if (faculty) {
        // Normalize to match Profile structure
        return {
            id: faculty.faculty_id,
            email: faculty.email,
            password: faculty.password,
            role: 'project_guide', // Implicit role
            organization_name: faculty.organization ? faculty.organization.name : 'Unknown', // Prefer joined name
            department_name: faculty.department_name,
            status: faculty.status || 'active',
            created_at: faculty.created_at,
            table: 'faculty'
        };
    }


    // 3. Check Org Admin Table
    const { data: oa, error: oaError } = await sb
        .from('org_admin')
        .select('*')
        .eq('email', email)
        .maybeSingle();

    if (oa) {
        return {
            id: oa.org_admin_id,
            email: oa.email,
            password: oa.password,
            role: 'org_admin',
            organization_name: oa.organization_name,
            department_name: null,
            status: 'active',
            created_at: oa.created_at,
            table: 'org_admin',
            first_login: true
        };
    }

    // 4. Check Departments Table (for HODs)
    const { data: hod, error: hodError } = await sb
        .from('departments')
        .select('*')
        .eq('hod_email', email)
        .maybeSingle();

    if (hod) {
        return {
            id: hod.id, // Using department ID as profile ID context, or hod_id if available? 
            // The user said "creates the hod... stored in departments table".
            // departments table has 'hod_id' (uuid) and 'id' (uuid).
            // I will use departments.id as reference, but return hod_id as the auth uid reference if needed.
            // actually standardizing on the table's primary key is usually safer for unique identification in frontend loops.
            email: hod.hod_email,
            password: hod.hod_password,
            role: 'hod',
            organization_name: hod.organization_name,
            department_name: hod.department_name,
            status: 'active', // HODs are active upon creation
            created_at: hod.created_at,
            table: 'departments',
            auth_uid: hod.hod_id, // Store the Auth UID here
            first_login: !hod.is_verified // If not verified, it's first login
        };
    }

    return null;
}

/**
 * Verify Login Credentials (Custom Auth)
 */
async function verifyCredentials(email, password) {
    const sb = getSupabase();
    if (!sb) return { success: false, error: 'Supabase client error' };

    // 1. Try Profiles
    try {
        const { data: profile, error } = await sb
            .from('profiles')
            .select('*')
            .eq('email', email)
            .eq('password', password)
            .maybeSingle();

        if (profile) {
            if (profile.status !== 'active') {
                return { success: false, error: 'Account is ' + profile.status };
            }
            return { success: true, user: profile };
        }
    } catch (e) {
        console.warn('Profiles table check skipped in login:', e);
    }

    // 2. Try Faculty
    // We assume 'faculty' has 'password' column as requested.
    const { data: faculty, error: facultyError } = await sb
        .from('faculty')
        .select('*, organization(name)')
        .eq('email', email)
        .eq('password', password)
        .maybeSingle();

    if (faculty) {
        // Check status if exists, else default active
        const status = faculty.status || 'active';
        if (status !== 'active') {
            return { success: false, error: 'Account is ' + status };
        }

        const user = {
            id: faculty.faculty_id,
            email: faculty.email,
            role: 'project_guide',
            organization_name: faculty.organization ? faculty.organization.name : 'Unknown',
            department_name: faculty.department_name,
            status: status,
            auth_uid: faculty.auth_uid
        };
        return { success: true, user: user };
    }


    // 3. Try Org Admin
    const { data: oa, error: oaError } = await sb
        .from('org_admin')
        .select('*')
        .eq('email', email)
        .eq('password', password)
        .maybeSingle();

    if (oa) {
        const user = {
            id: oa.org_admin_id,
            email: oa.email,
            role: 'org_admin',
            organization_name: oa.organization_name,
            department_name: null,
            status: 'active'
        };
        return { success: true, user: user };
    }

    // 4. Try Departments (HOD)
    const { data: hod, error: hodError } = await sb
        .from('departments')
        .select('*')
        .eq('hod_email', email)
        .eq('hod_password', password)
        .maybeSingle();

    if (hod) {
        const user = {
            id: hod.id,
            email: hod.hod_email,
            role: 'hod',
            organization_name: hod.organization_name,
            department_name: hod.department_name,
            status: 'active',
            auth_uid: hod.hod_id,
            first_login: !hod.is_verified
        };
        return { success: true, user: user };
    }

    return { success: false, error: 'Invalid credentials or user not found' };
}

/**
 * Register a new user in profiles
 */
async function createProfile(profileData) {
    const sb = getSupabase();
    const { data, error } = await sb
        .from('profiles')
        .insert([profileData])
        .select();


    if (error) {
        console.error('Error creating profile:', error);
        return { success: false, error: error.message };
    }
    return { success: true, data: data[0] };
}

/**
 * Create a user in Supabase Auth (without logging in)
 */
async function createAuthUser(email, password) {
    // Create a temporary client to avoid affecting the current session
    // We need to re-initialize a clean client
    const tempSb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
            persistSession: false, // Critical: Don't save session to storage
            autoRefreshToken: false,
            detectSessionInUrl: false
        }
    });

    const { data, error } = await tempSb.auth.signUp({
        email: email,
        password: password,
    });

    if (error) {
        console.error("Error creating auth user:", error);
        return { success: false, error: error.message };
    }
    return { success: true, data };
}
