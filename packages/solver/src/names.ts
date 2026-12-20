import type { Rng } from './prng';
import { pick } from './prng';

const FIRST_NAMES: readonly string[] = [
  'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Reyansh', 'Ayaan', 'Krishna',
  'Ishaan', 'Shaurya', 'Atharv', 'Kabir', 'Rohan', 'Karan', 'Vikram', 'Nikhil',
  'Siddharth', 'Pranav', 'Rahul', 'Deepak', 'Manish', 'Gaurav', 'Sanjay', 'Amit',
  'Ananya', 'Diya', 'Aadhya', 'Pari', 'Myra', 'Sara', 'Ira', 'Navya',
  'Kavya', 'Neha', 'Priya', 'Pooja', 'Shreya', 'Riya', 'Nandini', 'Sneha',
  'Lakshmi', 'Meenakshi', 'Geeta', 'Rekha', 'Seema', 'Alka', 'Veena', 'Usha',
  'Harish', 'Mahesh', 'Naresh', 'Dinesh', 'Prakash', 'Ashok', 'Vinod', 'Mohan',
];

export const SURNAMES: readonly string[] = [
  'Patel', 'Gupta', 'Agarwal', 'Bansal', 'Kapoor', 'Malhotra', 'Khanna', 'Bhatia',
  'Chopra', 'Nair', 'Iyer', 'Menon', 'Pillai', 'Rao', 'Reddy', 'Kulkarni',
  'Deshmukh', 'Patil', 'Chatterjee', 'Banerjee', 'Mukherjee', 'Sen', 'Bose', 'Das',
  'Singhania', 'Tiwari', 'Mishra', 'Pandey', 'Tripathi', 'Dubey', 'Saxena', 'Srivastava',
  'Mathur', 'Rastogi', 'Goyal', 'Mittal', 'Singhal', 'Chauhan', 'Rathore', 'Thakur',
  'Bhatt', 'Trivedi', 'Parekh', 'Desai', 'Shah', 'Kothari', 'Ahuja', 'Sethi',
  'Arora', 'Sood', 'Tandon', 'Kohli', 'Bajaj', 'Talwar', 'Khurana', 'Oberoi',
  'Nanda', 'Goenka', 'Somani', 'Dalmia', 'Bhargava', 'Chaturvedi', 'Upadhyay', 'Dwivedi',
];

export function makeIndianName(rng: Rng, surname: string, usedNames: Set<string>): string {
  for (let attempt = 0; attempt < 120; attempt++) {
    const candidate = `${pick(rng, FIRST_NAMES)} ${surname}`;
    if (!usedNames.has(candidate)) {
      usedNames.add(candidate);
      return candidate;
    }
  }
  const suffix = usedNames.size + 1;
  const fallback = `${pick(rng, FIRST_NAMES)}-${suffix} ${surname}`;
  usedNames.add(fallback);
  return fallback;
}
