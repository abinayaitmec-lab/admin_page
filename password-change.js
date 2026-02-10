// Password Change Logic for Organization Admins

/**
 * Initialize password change page
 */
/**
 * Initialize password change page
 */
function initPasswordChange() {
    const currentUser = getCurrentUser();

    // Check if user is logged in
    if (!currentUser) {
        showNotification('Please login first', 'error');
        setTimeout(() => {
            window.location.href = 'index.html';
        }, 1500);
        return;
    }

    // Check if user is OA or HOD
    if (currentUser.role !== 'org_admin' && currentUser.role !== 'hod') {
        showNotification('This page is only for Organization Admins and HODs', 'error');
        setTimeout(() => {
            window.location.href = 'index.html';
        }, 1500);
        return;
    }

    // Display user info
    document.getElementById('userEmail').textContent = currentUser.email;
}

/**
 * Handle password change
 */
async function changePassword(event) {
    event.preventDefault();

    const currentUser = getCurrentUser();

    // Safety check
    if (!currentUser) {
        window.location.href = 'index.html';
        return;
    }

    const currentPasswordInput = document.getElementById('currentPassword');
    const newPasswordInput = document.getElementById('newPassword');
    const confirmPasswordInput = document.getElementById('confirmPassword');

    const currentPassword = currentPasswordInput.value;
    const newPassword = newPasswordInput.value;
    const confirmPassword = confirmPasswordInput.value;

    const btn = event.target.querySelector('button');
    const originalText = btn.innerText;
    btn.disabled = true;
    btn.innerText = 'Updating...';

    try {
        const sb = getSupabase();

        // 1. Verify Current Password against DB
        // We can reuse getProfileByEmail to check password manually since we store plaintext
        const profile = await getProfileByEmail(currentUser.email);

        if (!profile) {
            showNotification('User record not found.', 'error');
            return;
        }

        if (profile.password !== currentPassword) {
            showNotification('Current password is incorrect', 'error');
            return;
        }

        // 2. Validate new password matches
        if (newPassword !== confirmPassword) {
            showNotification('New passwords do not match', 'error');
            return;
        }

        if (currentPassword === newPassword) {
            showNotification('New password must be different from current password', 'error');
            return;
        }

        // 3. Validate password strength
        const validation = validatePassword(newPassword);
        if (!validation.valid) {
            showNotification(validation.message, 'error');
            return;
        }


        // 4. Update Password in DB (Based on Role)
        let updateError = null;

        if (currentUser.role === 'org_admin') {
            const { error } = await sb
                .from('org_admin')
                .update({
                    password: newPassword,
                    // Org Admin has no "first_login" column in schema provided initially, 
                    // but we might want to track it if we added it. 
                    // However, the requirement didn't explicitly ask to add the column, just to store credentials.
                    // But typically password change implies first login is done.
                })
                .eq('org_admin_id', profile.id); // utilizing the ID from getProfileByEmail
            updateError = error;
        }
        else if (currentUser.role === 'hod') {
            const { error } = await sb
                .from('departments')
                .update({
                    hod_password: newPassword, // Update the HOD password column
                    is_verified: true,          // verifying the department/HOD
                })
                .eq('id', profile.id); // Profile ID for HOD is departments.id
            updateError = error;
        }
        else {
            // Fallback for Profiles (Super Admin or Legacy)
            const { error } = await sb
                .from('profiles')
                .update({
                    password: newPassword,
                    first_login: false
                })
                .eq('id', profile.id);
            updateError = error;
        }

        if (updateError) {
            console.error(updateError);
            showNotification('Error updating password in database: ' + updateError.message, 'error');
            return;
        }

        // 5. Sync with Supabase Auth (Try to update or create)
        try {
            // Attempt to sign in to get a session for update
            const { data: sessionData, error: signInError } = await sb.auth.signInWithPassword({
                email: currentUser.email,
                password: currentPassword
            });

            if (!signInError && sessionData.session) {
                // User exists in Auth -> Update Password
                const { error: authUpdateError } = await sb.auth.updateUser({ password: newPassword });
                if (authUpdateError) {
                    console.warn('Auth update failed:', authUpdateError);
                }
                await sb.auth.signOut(); // Logout to clear the Supabase session, keeping our custom session
            } else {
                // User might not exist in Auth (Legacy) -> Create them with NEW password
                // We use our helper if available, or just ignore if it's not critical for legacy.
                // But requirement says "credentials should store in the Auth table also".
                // So we try to create.
                if (typeof createAuthUser === 'function') {
                    await createAuthUser(currentUser.email, newPassword);
                }
            }
        } catch (authEx) {
            console.warn('Auth sync exception:', authEx);
            // Don't block the UI flow for this
        }

        // 6. Update Local Session
        currentUser.firstLogin = false;
        storeData('currentUser', currentUser);

        // Show success message
        showNotification('Password changed successfully! Redirecting...', 'success');

        // Redirect based on role
        setTimeout(() => {
            // Clear form
            currentPasswordInput.value = '';
            newPasswordInput.value = '';
            confirmPasswordInput.value = '';

            // Redirect
            if (currentUser.role === 'hod') {
                window.location.href = 'hod_dashboard.html';
            } else if (currentUser.role === 'org_admin') {
                window.location.href = 'oa_dashboard.html';
            } else {
                window.location.href = 'dashboard.html';
            }
        }, 2000);

    } catch (e) {
        console.error(e);
        showNotification('An unexpected error occurred.', 'error');
    } finally {
        btn.disabled = false;
        btn.innerText = originalText;
    }
}

// Initialize when DOM is loaded
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPasswordChange);
} else {
    initPasswordChange();
}
