import React from 'react';
import NexLogixAuth from '../components/auth/NexLogixAuth';
import { useAuth } from '../context/AuthContext';
import { login as apiLogin, register as apiRegister } from '../services/authService';

export default function AuthPage() {
  const { login } = useAuth();

  const handleAuthSuccess = async ({ email, password, fullName, phone, role, portalMode, isSignUp, rememberMe }) => {
    try {
      let result;
      if (isSignUp) {
        result = await apiRegister(fullName, email, phone, password, role);
      } else {
        result = await apiLogin(email, password);
        const actualRole = result?.user?.role?.toLowerCase();
        if (portalMode === 'driver' && actualRole !== 'driver') {
          throw new Error('This account belongs to Dispatch. Please use the Dispatch tab.');
        }
        if (portalMode === 'operator' && actualRole === 'driver') {
          throw new Error('This is a Fleet Driver account. Please switch to the Driver Portal tab to sign in.');
        }
      }
      // Updating auth state automatically causes App to route Operator vs Driver
      login(result.user, result.token, rememberMe);
    } catch (err) {
      throw err;
    }
  };

  return <NexLogixAuth onAuthSuccess={handleAuthSuccess} />;
}
