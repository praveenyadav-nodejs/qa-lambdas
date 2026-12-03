import type { PreSignUpTriggerEvent } from 'aws-lambda';
import {
  CognitoIdentityProviderClient,
  ListUsersCommand,
} from '@aws-sdk/client-cognito-identity-provider';

const cognitoClient = new CognitoIdentityProviderClient({ region: 'us-east-1' });

export const handler = async (
  event: PreSignUpTriggerEvent,
): Promise<PreSignUpTriggerEvent | undefined> => {
  console.log('EVENT', event);
  const aws_user_pool_id = 'us-east-1_j3k3Io9Ta';
  const userEmail = event.request.userAttributes.email;
  const params = {
    UserPoolId: aws_user_pool_id,
    AttributesToGet: ['sub', 'email'],
    Filter: 'email = "' + userEmail + '"',
  };
  // We can remove all the console statement after deploying and testing on AWS.
  console.log('Custom params', params);

  const result = await cognitoClient.send(new ListUsersCommand(params));

  if (result && result.Users && result.Users[0] && result.Users[0].Username) {
    console.log('Found existing users with this email: ', result.Users);
    if (result.Users.length > 0) {
      const username = result.Users[0].Username;
      const provider_name = username.split('_')[0];
      const provider_type = result.Users[0].UserStatus;

      console.log('username', username);
      console.log('provider name', provider_name);
      console.log('provider type', provider_type);

      switch (provider_name) {
        case 'google':
          throw new Error(
            `Looks like a My Stories Matter account exists for ${userEmail} through Google Sign In.`,
          );
        case 'signinwithapple':
          throw new Error(
            `Looks like a My Stories Matter account exists for ${userEmail} through Apple Sign In.`,
          );
        default:
          throw new Error(
            `Looks like a My Stories Matter account exists for ${userEmail} not through social login (not using Google or Apple Sign In). Head back to the login page and enter your email and password.`,
          );
      }
    }
  } else {
    console.log('New signup', result);
    return event;
  }
};
