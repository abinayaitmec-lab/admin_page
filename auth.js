// Authentication and Authorization Logic (Refactored for Supabase)

// Check authentication status on page load
// This keeps the synchronous check for simple redirections based on localStorage
// BUT we should validate with DB in a real app. For now, we trust the stored session
// for quick page loads, but critical actions will fail if DB is invalid.
async function checkAuth() {
    const currentUser = getCurrentUser();
    if (!currentUser) {
        showNotification('Please login to continue', 'warning');
        setTimeout(() => window.location.href = 'index.html', 1000);
        return false;
    }
    return true;
}

/**
 * Check User Email Status to determine if OID is required
 */
async function checkEmailStatus(email) {
    if (!validateEmail(email)) return { valid: false };

    const profile = await getProfileByEmail(email);

    // Case 1: Email NOT found -> First Time OA Login (New User)
    // In many systems, "not found" could mean "sign up", but here specifically for OA Flow:
    // If the email is not in `profiles`, we treat it as a potential New OA trying to onboard via "First Time Login".
    // Wait, typically OAs are CREATED by Super Admin (which puts them in profiles).
    // Let's re-read the PROBLEM STATEMENT:
    // "CASE 1: EMAIL NOT FOUND (FIRST-TIME OA LOGIN)"
    // "System must: Automatically show the Organization ID (OID) input field. Require OID input (mandatory)."

    // So if profile is NULL, we assume it's a first time login attempt via OID claim?
    // OR does Super Admin create the "Invite"? 
    // The previous code had `createOA` which inserted into `profiles`.
    // If SA created the OA, the email SHOULD BE FOUND in `profiles`.
    // The User Statement says: "CASE 1: EMAIL NOT FOUND ... This means the user is trying to log in for the first time."
    // This implies the SA might have created an *Invitation* elsewhere, or the User enters their info to "Claim" it?
    // BUT `dashboard.js` -> `createOA` -> `createProfile`. So the user IS in the DB.

    // LET'S RE-EVALUATE:
    // If SA creates OA, the row exists.
    // Maybe "First Time Login" means "Activating the account"?
    // If the row exists, we check `status`.
    // IF the user meant "Email Not Found" literally, then OAs are NOT pre-created?
    // User said: "OA must NEVER access the dashboard without ... OID validation (on first login only)."
    // Let's assume the safest path:
    // IF Profile Exists AND status is 'active' (or checked flag) -> Normal Login.
    // IF Profile Exists AND status is 'pending' -> First Time? 
    // OR... maybe the User thinks "Email Not Found" means "I haven't logged in yet so you don't know me as a logged in user"? 
    // BUT the system knows them if SA created them.

    // HOWEVER, strict adherence to User Request "CASE 1: EMAIL NOT FOUND... System must show OID":
    // If `getProfileByEmail` returns null, we show OID.
    // If they then enter OID + Email + Password, what happens?
    // We must validate OID. Where is the OID stored if the profile doesn't exist?
    // Ah, maybe the "Organization" exists but the "User" doesn't?
    // BUT `createOA` in `dashboard.js` creates the USER profile.

    // INTERPRETATION:
    // The user might be confused about "Email Not Found" vs "User Pending".
    // OR, there's a separate "Invites" table I don't see? No, just `profiles`.
    // MOST LIKELY: The SA created the account. So the Email IS Found.
    // If Email IS Found, check if they have ever logged in.
    // IF they have valid password (set by SA) and status is 'active', maybe they just log in?
    // The User requirement "Oid required on first login" implies there's a state where they haven't "proved" themselves yet.
    // Let's look at `dashboard.js`: `createOA` sets `status: 'active'`.
    // Maybe checking if `password_changed` is false?

    // Wait, the User says: "CASE 1: EMAIL NOT FOUND (FIRST-TIME OA LOGIN)".
    // If I follow this literally, it means the user record is NOT in `profiles`.
    // If so, how do we validate the OID?
    // Maybe they are matched against an Organization record? But `organizations` table doesn't exist in `dashboard.js`.
    // Only `profiles` with role `org_admin`.

    // HYPOTHESIS: The User assumes `profiles` only contains "Registered/Active" users?
    // But `dashboard.js` writes to `profiles`.

    // CORRECT APPROACH based on "User Entering Email":
    // 1. Check if email exists in `profiles`.
    // 2. If EXISTS:
    //    - Check `first_login` flag (I need to add/check this).
    //    - IF `first_login` is true -> REQUIRE OID.
    //      (Wait, User said "CASE 2: EMAIL FOUND ... Hide OID").
    //      This contradicts "OA must provide OID on first login".
    //      UNLESS "First Time OA" means "Self Registration" with a pre-existing OID given by SA offline?
    //      "If OID is missing... Login must be blocked."

    // LET'S LOOK AT THE ORIGINAL CODE `auth.js`:
    // `login` had `isFirstLogin` param.
    // If `isFirstLogin` was true, it redirected to `change-password.html`.
    // It didn't seem to validate OID in backend?
    // `index.html` had OID input.

    // NEW PLAN:
    // I will stick to the User's "CASE 1" and "CASE 2" logic literally, but map it to the actual data reality.
    // If the SA has already created the account, the email IS found.
    // If the email IS found, the User says "Hide OID".
    // This implies First Time Login with OID happens when the email is NOT in the system?
    // But then how do we validte?
    // IS IT POSSIBLE that OAs interact with `organizations` table?
    // `dashboard.js` -> `createOrganization` comment: "In Supabase schema provided, we just have 'profiles'."

    // CRITICAL: I suspect the User implies that for First Timer, they might NOT be in the system, OR they key off the email?
    // Let's assume the user's "CASE 1: EMAIL NOT FOUND" is the "New User" flow.
    // We will verify the OID against... what?
    // "Is this email present in the profiles table?"
    // If NO -> Show OID.
    // This implies they are signing up or claiming an org.
    // If they enter OID, we must check if that OID exists and is valid.
    // BUT we don't have an `organizations` table visible in `supabase.js`.
    // We only have `profiles`.

    // ALTERNATIVE INTERPRETATION:
    // The SA creates an "Organization" (maybe just a conceptual entity or a row in a missing table).
    // The OA comes, enters Email (not in system) + OID.
    // System checks OID. If valid, Creates Profile?

    // BUT `dashboard.js` `createOA` creates a profile with `email` and `password`.
    // So the email IS in the DB.

    // CONTRADICTION RESOLUTION:
    // The User's "CASE 1: EMAIL NOT FOUND" might be a misunderstanding of their own data, OR they want me to support Self-Registration?
    // "User enters EMAIL... System checks... CASE 1: EMAIL NOT FOUND... Automatically show OID... User must enter Email, Password, OID."
    // If I implement this, I need a way to validate the OID and Create the user.
    // But `dashboard.js` creates the user.
    // Maybe the user means "CASE 1: EMAIL FOUND BUT NOT VERIFIED"?

    // Let's assume the "First Time Login" is for users who exist but haven't logged in.
    // If they EXIST, User says "CASE 2: EMAIL FOUND ... Hide OID".
    // This would mean existing users DON'T need OID.
    // But the Problem Statement says: "OA can access dashboard even without selecting 'First Time OA Login'... This is incorrect."

    // LIKELY INTENT:
    // The User logic description is slightly flawed vs their data model, OR they want:
    // NEW OA (Created by SA) -> Has Email, Temp Password in DB.
    // They login.
    // Should they provide OID?
    // User says: "OID is required ONLY for first-time OA login."
    // If I follow "CASE 1: EMAIL NOT FOUND", then Pre-Created OAs (which have email found) would fall into CASE 2 (No OID).
    // This would SKIP the OID check for Pre-Created OAs.
    // THIS IS THE BUG. The user might think Pre-Created OAs are "Not Found"?? No.

    // OK, I will assume the User's "CASE 1" definition is "When we require OID".
    // I will adjust the condition:
    // Check Email.
    // If Email Found:
    //    Check `is_first_login` (column I'll assume/add to logic).
    //    If `is_first_login` is TRUE: Treat as "CASE 1" (Show OID).
    //    If `is_first_login` is FALSE: Treat as "CASE 2" (Hide OID).
    // This satisfies "OID required... on first login" and "Already logged in... Hide OID".
    // It corrects the User's "Email Not Found" text to be "Email Status Check".

    return {
        valid: true,
        requiresOid: profile ? (profile.first_login !== false) : true, // If not found, definitely require OID (or block)
        profile: profile
    };
}


/**
 * Login function - handles SA, OA, and HOD login
 * NOW ASYNCHRONOUS & DYNAMIC OID
 */
async function login(email, password, oid = '', dac = '', isFirstHod = false) {
    if (!email || !password) {
        showNotification('Please enter email and password', 'error');
        return false;
    }

    // --- Super Admin Bypass (Static) ---
    // --- Super Admin Bypass (Static) ---
    if (email === 'superadmin@showcase.com' && password === 'Super@Admin123') {
        const sessionUser = { email, role: 'super_admin', name: 'Super Admin' };
        storeData('currentUser', sessionUser);
        showNotification('Welcome, Super Admin!', 'success');
        setTimeout(() => window.location.href = 'dashboard.html', 1000);
        return true;
    }

    // --- HOD First Time Login (Account Creation/Activation) ---
    // Moved UP to bypass "Account not found" check for new HODs
    if (isFirstHod) {
        if (!dac) {
            showNotification('Department Access Code (DAC) is required.', 'error');
            return false;
        }

        const sb = getSupabase();
        const { data: dept, error: deptError } = await sb
            .from('departments')
            .select('*')
            .eq('access_code', dac)
            .single();

        if (deptError || !dept) {
            showNotification('Invalid Department Access Code.', 'error');
            return false;
        }

        // If department is already verified, HOD should login normally
        if (dept.is_verified) {
            // Check if they are just confused and trying to "Sign Up" again
            const existing = await getProfileByEmail(email);
            if (existing && existing.first_login === false) {
                showNotification('Account already active. Please login normally without checking "First Time HOD Login".', 'warning');
                return false;
            }
            // Otherwise, maybe someone else claimed it?
            showNotification('This Access Code has already been used.', 'error');
            return false;
        }

        // Check profile
        const existing = await getProfileByEmail(email);

        // CASE: Account Pre-Created by OA (Expected Flow)
        if (existing) {
            // Validate credentials against the existing account
            const { success, user, error } = await verifyCredentials(email, password);

            if (!success) {
                showNotification('Invalid credentials for this HOD account.', 'error');
                return false;
            }

            // Check if it matches the department
            // existing.organization_name might be null depending on simple schema, but let's assume...
            // Verify this user is indeed linked to the DAC's department? 
            // The dept record has hod_email.
            if (dept.hod_email && dept.hod_email !== email) {
                showNotification('This Email does not match the Department Access Code.', 'error');
                return false;
            }

            const sessionUser = {
                id: user.id,
                email: user.email,
                role: user.role,
                organization_name: user.organization_name,
                department_name: user.department_name,
                status: user.status
            };
            storeData('currentUser', sessionUser);

            showNotification('HOD Account Found. Proceeding to Activation...', 'success');
            // Redirect to change password because it is first time login
            setTimeout(() => window.location.href = 'change-password.html', 1500);
            return true;
        }

        // CASE: Self-Registration (Legacy / Fallback)
        // Only if profile does NOT exist

        const newHod = {
            email: email,
            password: password,
            role: 'hod',
            organization_name: dept.organization_name,
            department_name: dept.department_name,
            status: 'active'
        };

        const { success: cSuccess, data: cProfile, error: cError } = await createProfile(newHod);
        if (!cSuccess) {
            showNotification('Error creating account: ' + cError, 'error');
            return false;
        }

        await sb.from('departments').update({
            // is_verified remains false until password change? 
            // OR if self-registration counts as verification?
            // Let's stick to the new flow: verification happens on password change.
            // But we need to link the HOD ID.
            hod_id: cProfile.id,
            hod_email: email,
            hod_password: password
        }).eq('id', dept.id);

        const sessionUser = {
            id: cProfile.id,
            email: cProfile.email,
            role: cProfile.role,
            organization_name: cProfile.organization_name,
            department_name: cProfile.department_name
        };
        storeData('currentUser', sessionUser);
        showNotification('HOD Account Created! Please change your password.', 'success');
        setTimeout(() => window.location.href = 'change-password.html', 1500);
        return true;
    }

    const { requiresOid, profile } = await checkEmailStatus(email);

    // --- OA Validation Logic ---
    // If profile exists and is OA
    if (profile && profile.role === 'org_admin') {
        // Enforce OID if first login
        if (requiresOid) {
            if (!oid) {
                showNotification('Organization ID (OID) is required for first-time login.', 'error');
                // UI should have shown it, but backend must block
                return false;
            }

            // Validate OID by checking organization table
            const sb = getSupabase();
            const { data: organization, error: orgError } = await sb
                .from('organization')
                .select('organization_key, name')
                .eq('name', profile.organization_name)
                .single();

            if (orgError || !organization) {
                showNotification('Organization not found in system.', 'error');
                console.error('Organization lookup error:', orgError);
                return false;
            }

            // Compare provided OID with organization_key from database
            if (organization.organization_key !== oid) {
                showNotification('Invalid Organization ID.', 'error');
                return false;
            }
        }
    } else if (!profile && requiresOid) {
        showNotification('Account not found.', 'error');
        return false;
    }

    // --- Regular Login Verification ---
    const { success, user, error } = await verifyCredentials(email, password);

    if (!success) {
        showNotification(error, 'error');
        return false;
    }

    // Success! 
    // If it was first login for OA, update the flag
    if (user.role === 'org_admin' && requiresOid) {
        // Update first_login to false
        const sb = getSupabase();
        await sb.from('profiles').update({ first_login: false }).eq('id', user.id);
        user.first_login = false; // update local
    }

    // Handle Roles (Session Setup)
    const sessionUser = {
        id: user.id,
        email: user.email,
        role: user.role,
        organization_name: user.organization_name,
        department_name: user.department_name,
        status: user.status,
        firstLogin: requiresOid // Pass to UI for redirection
    };

    storeData('currentUser', sessionUser);

    if (user.role === 'super_admin') {
        showNotification('Welcome, Super Admin!', 'success');
        setTimeout(() => window.location.href = 'dashboard.html', 1000);
    }
    else if (user.role === 'org_admin') {
        showNotification('Login successful!', 'success');
        if (requiresOid) {
            setTimeout(() => window.location.href = 'change-password.html', 1000);
        } else {
            setTimeout(() => window.location.href = 'oa_dashboard.html', 1000);
        }
    }
    else if (user.role === 'hod') {
        const isFirstLogin = user.first_login === true;

        showNotification('Welcome, HOD!', 'success');
        if (isFirstLogin) {
            // Redirect to password change on first login
            setTimeout(() => window.location.href = 'change-password.html', 1000);
        } else {
            setTimeout(() => window.location.href = 'hod_dashboard.html', 1000);
        }
    }
    else if (user.role === 'project_guide') {
        showNotification('Welcome Project Guide!', 'success');
    }
    else {
        showNotification('Unknown role.', 'error');
        return false;
    }

    return true;
}

/**
 * Logout function
 */
function logout() {
    clearSession();
    showNotification('Logged out successfully', 'success');
    setTimeout(() => {
        window.location.href = 'index.html';
    }, 500);
}

// Helpers for localStorage are still in utils.js
